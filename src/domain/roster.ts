/**
 * Splits registrations (ordered by registration time) into players and waitlist.
 * Because status is derived from order, lowering the maximum moves the latest players to the top
 * of the waitlist, and raising it or removing a player promotes the first waitlist entries.
 */
export function splitRoster<T>(entries: readonly T[], maxPlayers: number): { players: T[]; waitlist: T[] } {
  return { players: entries.slice(0, maxPlayers), waitlist: entries.slice(maxPlayers) };
}
