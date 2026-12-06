import type { Response } from 'express';
import type { ListKey, ListsRepository } from '../database/lists.ts';
import type { RoundsRepository } from '../database/rounds.ts';
import type { FieldErrors, FormValues } from '../domain/validation.ts';

export interface Dependencies {
  rounds: RoundsRepository;
  lists: ListsRepository;
}

export type TabKey = 'board-games' | ListKey;

export const TABS: ReadonlyArray<{ key: TabKey; label: string; path: string }> = [
  { key: 'board-games', label: 'Board games', path: '/' },
  { key: 'mario-kart', label: 'Mario Kart', path: '/mario-kart' },
  { key: 'pizza', label: 'Pizza order', path: '/pizza' },
];

export const LIST_METADATA: Record<ListKey, { title: string; showCount: boolean; exportFile: string }> = {
  'mario-kart': { title: 'Mario Kart tournament', showCount: false, exportFile: 'mario-kart-participants.txt' },
  pizza: { title: 'Pizza order', showCount: true, exportFile: 'pizza-order.txt' },
};

export function isTabKey(value: unknown): value is TabKey {
  return TABS.some((tab) => tab.key === value);
}

export function tabUrl(base: string, tab: TabKey, anchor?: string): string {
  const path = TABS.find((candidate) => candidate.key === tab)?.path ?? '/';
  return `${base}${path}${anchor ? `#${anchor}` : ''}`;
}

/** A form re-rendered with the submitted values and per-field errors. */
export interface FormState {
  id: string;
  values: FormValues;
  errors: FieldErrors;
}

export interface RenderOptions {
  status?: number;
  form?: FormState;
  message?: string;
}

export async function renderTab(
  response: Response,
  dependencies: Dependencies,
  tab: TabKey,
  options: RenderOptions = {},
): Promise<void> {
  const { status = 200, form, message } = options;
  const locals = {
    tab,
    tabs: TABS,
    message,
    // Don't auto-refresh away validation errors or messages the user still has to read.
    autoRefresh: status === 200 && !form && !message,
    isOpen: (id: string) => form?.id === id,
    valueFor: (id: string, field: string, fallback: unknown) =>
      form?.id === id ? (form.values[field] ?? '') : String(fallback ?? ''),
    errorFor: (id: string, field: string) => (form?.id === id ? form.errors[field] : undefined),
  };

  if (tab === 'board-games') {
    const rounds = await dependencies.rounds.listWithRosters();
    response.status(status).render('board-games', { ...locals, rounds });
  } else {
    const list = await dependencies.lists.get(tab);
    response.status(status).render('list', { ...locals, list, metadata: LIST_METADATA[tab] });
  }
}

export function parseId(raw: string | undefined): number | undefined {
  if (!raw || !/^\d{1,9}$/.test(raw)) return undefined;
  return Number(raw);
}
