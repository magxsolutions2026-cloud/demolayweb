/** Chapter offices in order of rank; unknown positions follow alphabetically. */
const RANK = [
  'master councilor',
  'senior councilor',
  'junior councilor',
  'scribe',
  'treasurer',
  'chaplain',
  'senior deacon',
  'junior deacon',
];

export function rankOf(position: string) {
  const index = RANK.indexOf(position.trim().toLowerCase());
  return index === -1 ? RANK.length : index;
}

export function sortOfficersByRank<T extends { position: string }>(officers: T[]): T[] {
  return [...officers].sort((a, b) => rankOf(a.position) - rankOf(b.position) || a.position.localeCompare(b.position));
}
