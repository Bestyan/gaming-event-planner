export type FieldErrors = Record<string, string>;
export type FormValues = Record<string, string>;

export type ValidationResult<T> =
  | { ok: true; value: T; values: FormValues }
  | { ok: false; errors: FieldErrors; values: FormValues };

export interface RoundInput {
  name: string;
  description: string;
  playingTime: string;
  minPlayers: number;
  maxPlayers: number;
  responsible: string;
}

export interface RegistrationInput {
  name: string;
  comment: string;
}

export interface EntryInput {
  name: string;
}

// Bidirectional overrides/isolates can visually spoof names, so they are stripped along with control characters.
const BIDIRECTIONAL_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;

/**
 * Trims and sanitizes user input: well-formed UTF-16 (encodes cleanly as UTF-8), NFC-normalized,
 * no control characters (newlines are kept only for multiline fields).
 */
export function sanitizeText(input: unknown, options: { multiline?: boolean } = {}): string {
  if (typeof input !== 'string') return '';
  let text = input.toWellFormed().normalize('NFC').replace(/\r\n?/g, '\n').replace(BIDIRECTIONAL_CONTROLS, '');
  text = options.multiline
    ? text.replace(/[^\P{Cc}\n]/gu, '')
    : text.replace(/\p{Cc}+/gu, ' ');
  return text.trim();
}

/** Length in Unicode code points, matching Postgres char_length(). */
export function textLength(text: string): number {
  return [...text].length;
}

interface TextRule {
  label: string;
  max: number;
  required?: boolean;
  multiline?: boolean;
}

function checkText(raw: unknown, rule: TextRule): { value: string; error?: string } {
  const value = sanitizeText(raw, { multiline: rule.multiline });
  if (rule.required !== false && value === '') return { value, error: `${rule.label} must not be empty.` };
  if (textLength(value) > rule.max) {
    return { value, error: `${rule.label} must be at most ${rule.max} characters.` };
  }
  return { value };
}

function checkPlayerCount(raw: unknown, label: string): { value: string; number: number; error?: string } {
  const value = sanitizeText(raw);
  if (value === '') return { value, number: NaN, error: `${label} must not be empty.` };
  if (!/^\d+$/.test(value)) return { value, number: NaN, error: `${label} must be a number.` };
  const number = Number(value);
  if (number < 2 || number > 99) return { value, number, error: `${label} must be between 2 and 99.` };
  return { value, number };
}

type Body = Record<string, unknown> | undefined;

function collect<T>(
  checks: Record<string, { value: string; error?: string }>,
  build: () => T,
  extraErrors: FieldErrors = {},
): ValidationResult<T> {
  const errors: FieldErrors = { ...extraErrors };
  const values: FormValues = {};
  for (const [field, check] of Object.entries(checks)) {
    values[field] = check.value;
    if (check.error && !errors[field]) errors[field] = check.error;
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors, values } : { ok: true, value: build(), values };
}

export function validateRound(body: Body): ValidationResult<RoundInput> {
  const name = checkText(body?.name, { label: 'Round name', max: 50 });
  const description = checkText(body?.description, { label: 'Description', max: 500, multiline: true });
  const playingTime = checkText(body?.playingTime, { label: 'Playing time', max: 50 });
  const minPlayers = checkPlayerCount(body?.minPlayers, 'Minimum players');
  const maxPlayers = checkPlayerCount(body?.maxPlayers, 'Maximum players');
  const responsible = checkText(body?.responsible, { label: 'Responsible person', max: 100 });

  const extra: FieldErrors = {};
  if (!minPlayers.error && !maxPlayers.error && minPlayers.number > maxPlayers.number) {
    extra.maxPlayers = 'Maximum players must be at least the minimum players.';
  }

  return collect(
    { name, description, playingTime, minPlayers, maxPlayers, responsible },
    () => ({
      name: name.value,
      description: description.value,
      playingTime: playingTime.value,
      minPlayers: minPlayers.number,
      maxPlayers: maxPlayers.number,
      responsible: responsible.value,
    }),
    extra,
  );
}

export function validateRegistration(body: Body): ValidationResult<RegistrationInput> {
  const name = checkText(body?.name, { label: 'Name', max: 50 });
  const comment = checkText(body?.comment, { label: 'Comment', max: 100, required: false });
  return collect({ name, comment }, () => ({ name: name.value, comment: comment.value }));
}

export function validateEntry(body: Body): ValidationResult<EntryInput> {
  const name = checkText(body?.name, { label: 'Name', max: 50 });
  return collect({ name }, () => ({ name: name.value }));
}

export function validateDescription(body: Body): ValidationResult<{ description: string }> {
  const description = checkText(body?.description, {
    label: 'Description',
    max: 500,
    required: false,
    multiline: true,
  });
  return collect({ description }, () => ({ description: description.value }));
}

/** GitHub-style removal confirmation: the typed text must exactly match (after trimming). */
export function confirmationMatches(typed: unknown, expected: string): boolean {
  return sanitizeText(typed) === expected;
}
