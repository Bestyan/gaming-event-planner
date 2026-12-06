import type pg from 'pg';
import { splitRoster } from '../domain/roster.ts';
import type { RegistrationInput, RoundInput } from '../domain/validation.ts';
import { isForeignKeyViolation, isUniqueViolation } from './pool.ts';

export interface Registration {
  id: number;
  roundId: number;
  name: string;
  comment: string;
}

export interface Round extends RoundInput {
  id: number;
}

export interface RoundWithRoster extends Round {
  players: Registration[];
  waitlist: Registration[];
}

export type MutationResult = 'ok' | 'not-found' | 'duplicate';

const ROUND_COLUMNS = `id, name, description, playing_time AS "playingTime", min_players AS "minPlayers",
  max_players AS "maxPlayers", responsible`;
const REGISTRATION_COLUMNS = `id, round_id AS "roundId", name, comment`;

export class RoundsRepository {
  readonly #pool: pg.Pool;

  constructor(pool: pg.Pool) {
    this.#pool = pool;
  }

  async listWithRosters(): Promise<RoundWithRoster[]> {
    const [rounds, registrations] = await Promise.all([
      this.#pool.query<Round>(`SELECT ${ROUND_COLUMNS} FROM rounds ORDER BY id`),
      this.#pool.query<Registration>(`SELECT ${REGISTRATION_COLUMNS} FROM round_registrations ORDER BY round_id, id`),
    ]);
    const byRound = Map.groupBy(registrations.rows, (registration) => registration.roundId);
    return rounds.rows.map((round) => ({ ...round, ...splitRoster(byRound.get(round.id) ?? [], round.maxPlayers) }));
  }

  async get(id: number): Promise<Round | undefined> {
    const { rows } = await this.#pool.query<Round>(`SELECT ${ROUND_COLUMNS} FROM rounds WHERE id = $1`, [id]);
    return rows[0];
  }

  async create(input: RoundInput): Promise<{ result: MutationResult; id?: number }> {
    try {
      const { rows } = await this.#pool.query<{ id: number }>(
        `INSERT INTO rounds (name, description, playing_time, min_players, max_players, responsible)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [input.name, input.description, input.playingTime, input.minPlayers, input.maxPlayers, input.responsible],
      );
      return { result: 'ok', id: rows[0]?.id };
    } catch (error) {
      if (isUniqueViolation(error)) return { result: 'duplicate' };
      throw error;
    }
  }

  async update(id: number, input: RoundInput): Promise<MutationResult> {
    try {
      const { rowCount } = await this.#pool.query(
        `UPDATE rounds SET name = $2, description = $3, playing_time = $4, min_players = $5, max_players = $6,
           responsible = $7, updated_at = now()
         WHERE id = $1`,
        [id, input.name, input.description, input.playingTime, input.minPlayers, input.maxPlayers, input.responsible],
      );
      return rowCount ? 'ok' : 'not-found';
    } catch (error) {
      if (isUniqueViolation(error)) return 'duplicate';
      throw error;
    }
  }

  /** Deletes only if the confirmation equals the current name, so a concurrent rename can't be deleted blindly. */
  async deleteConfirmed(id: number, confirmedName: string): Promise<boolean> {
    const { rowCount } = await this.#pool.query('DELETE FROM rounds WHERE id = $1 AND name = $2', [id, confirmedName]);
    return rowCount === 1;
  }

  async getRegistration(roundId: number, id: number): Promise<Registration | undefined> {
    const { rows } = await this.#pool.query<Registration>(
      `SELECT ${REGISTRATION_COLUMNS} FROM round_registrations WHERE round_id = $1 AND id = $2`,
      [roundId, id],
    );
    return rows[0];
  }

  async addRegistration(roundId: number, input: RegistrationInput): Promise<MutationResult> {
    try {
      await this.#pool.query('INSERT INTO round_registrations (round_id, name, comment) VALUES ($1, $2, $3)', [
        roundId,
        input.name,
        input.comment,
      ]);
      return 'ok';
    } catch (error) {
      if (isUniqueViolation(error)) return 'duplicate';
      if (isForeignKeyViolation(error)) return 'not-found';
      throw error;
    }
  }

  async updateRegistration(roundId: number, id: number, input: RegistrationInput): Promise<MutationResult> {
    try {
      const { rowCount } = await this.#pool.query(
        `UPDATE round_registrations SET name = $3, comment = $4, updated_at = now()
         WHERE round_id = $1 AND id = $2`,
        [roundId, id, input.name, input.comment],
      );
      return rowCount ? 'ok' : 'not-found';
    } catch (error) {
      if (isUniqueViolation(error)) return 'duplicate';
      throw error;
    }
  }

  async deleteRegistrationConfirmed(roundId: number, id: number, confirmedName: string): Promise<boolean> {
    const { rowCount } = await this.#pool.query(
      'DELETE FROM round_registrations WHERE round_id = $1 AND id = $2 AND name = $3',
      [roundId, id, confirmedName],
    );
    return rowCount === 1;
  }
}
