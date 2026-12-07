/** Chapter offices in official order of rank. Used for the officer form suggestions and for sorting officers. */
export const OFFICE_SUGGESTIONS = [
  'Master Councilor',
  'Senior Councilor',
  'Junior Councilor',
  'Treasurer',
  'Scribe',
  'Senior Deacon',
  'Junior Deacon',
  'Senior Steward',
  'Junior Steward',
  'Chaplain',
  'Marshal',
  'Standard Bearer',
  'Almoner',
  'Orator',
  'First Preceptor',
  'Second Preceptor',
  'Third Preceptor',
  'Fourth Preceptor',
  'Fifth Preceptor',
  'Sixth Preceptor',
  'Seventh Preceptor',
  'Sentinel',
];

const RANK = OFFICE_SUGGESTIONS.map((o) => o.toLowerCase());

/** Position of an office in the official order; unknown positions sort after all known ones. */
export function rankOf(position: string) {
  const index = RANK.indexOf(position.trim().replace(/\s+/g, ' ').toLowerCase());
  return index === -1 ? RANK.length : index;
}

export function sortOfficersByRank<T extends { position: string }>(officers: T[]): T[] {
  return [...officers].sort((a, b) => rankOf(a.position) - rankOf(b.position) || a.position.localeCompare(b.position));
}
