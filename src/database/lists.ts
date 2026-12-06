import type pg from 'pg';
import { isUniqueViolation, withTransaction } from './pool.ts';

export const LIST_KEYS = ['mario-kart', 'pizza'] as const;
export type ListKey = (typeof LIST_KEYS)[number];

export function isListKey(value: unknown): value is ListKey {
  return LIST_KEYS.includes(value as ListKey);
}

export interface ListEntry {
  id: number;
  name: string;
}

export interface ListWithEntries {
  key: ListKey;
  description: string;
  registrationsOpen: boolean;
  entries: ListEntry[];
}

export type EntryMutationResult = 'ok' | 'not-found' | 'duplicate' | 'closed' | 'mismatch';

export class ListsRepository {
  readonly #pool: pg.Pool;

  constructor(pool: pg.Pool) {
    this.#pool = pool;
  }

  async get(key: ListKey): Promise<ListWithEntries> {
    const [list, entries] = await Promise.all([
      this.#pool.query<{ description: string; registrationsOpen: boolean }>(
        'SELECT description, registrations_open AS "registrationsOpen" FROM lists WHERE key = $1',
        [key],
      ),
      this.#pool.query<ListEntry>('SELECT id, name FROM list_entries WHERE list_key = $1 ORDER BY id', [key]),
    ]);
    const row = list.rows[0];
    if (!row) throw new Error(`List ${key} is missing; did the migrations run?`);
    return { key, ...row, entries: entries.rows };
  }

  async getEntry(key: ListKey, id: number): Promise<ListEntry | undefined> {
    const { rows } = await this.#pool.query<ListEntry>(
      'SELECT id, name FROM list_entries WHERE list_key = $1 AND id = $2',
      [key, id],
    );
    return rows[0];
  }

  async addEntry(key: ListKey, name: string): Promise<EntryMutationResult> {
    return this.#whileOpen(key, async (client) => {
      await client.query('INSERT INTO list_entries (list_key, name) VALUES ($1, $2)', [key, name]);
      return 'ok';
    });
  }

  async updateEntry(key: ListKey, id: number, name: string): Promise<EntryMutationResult> {
    return this.#whileOpen(key, async (client) => {
      const { rowCount } = await client.query(
        'UPDATE list_entries SET name = $3, updated_at = now() WHERE list_key = $1 AND id = $2',
        [key, id, name],
      );
      return rowCount ? 'ok' : 'not-found';
    });
  }

  async deleteEntryConfirmed(key: ListKey, id: number, confirmedName: string): Promise<EntryMutationResult> {
    return this.#whileOpen(key, async (client) => {
      const { rowCount } = await client.query(
        'DELETE FROM list_entries WHERE list_key = $1 AND id = $2 AND name = $3',
        [key, id, confirmedName],
      );
      return rowCount ? 'ok' : 'mismatch';
    });
  }

  async setDescription(key: ListKey, description: string): Promise<void> {
    await this.#pool.query('UPDATE lists SET description = $2, updated_at = now() WHERE key = $1', [key, description]);
  }

  async setRegistrationsOpen(key: ListKey, open: boolean): Promise<void> {
    await this.#pool.query('UPDATE lists SET registrations_open = $2, updated_at = now() WHERE key = $1', [key, open]);
  }

  /** Runs a mutation only while registrations are open; the row lock serializes against admin toggles. */
  async #whileOpen(
    key: ListKey,
    work: (client: pg.PoolClient) => Promise<EntryMutationResult>,
  ): Promise<EntryMutationResult> {
    try {
      return await withTransaction(this.#pool, async (client) => {
        const { rows } = await client.query<{ open: boolean }>(
          'SELECT registrations_open AS open FROM lists WHERE key = $1 FOR SHARE',
          [key],
        );
        if (!rows[0]?.open) return 'closed';
        return work(client);
      });
    } catch (error) {
      if (isUniqueViolation(error)) return 'duplicate';
      throw error;
    }
  }
}
