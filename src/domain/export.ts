/** One name per line; the file ends on an empty line. */
export function formatNameList(names: readonly string[]): string {
  return names.map((name) => `${name}\n`).join('');
}
