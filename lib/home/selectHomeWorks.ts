export function selectHomeWorks<T extends { artistId: string }>(
  works: readonly T[],
  restLimit = 6,
): { hero: T | null; rest: T[] } {
  const hero = works[0] ?? null;
  if (!hero) return { hero: null, rest: [] };
  const seen = new Set<string>([hero.artistId]);
  const rest: T[] = [];
  for (let index = 1; index < works.length && rest.length < restLimit; index += 1) {
    const work = works[index];
    if (seen.has(work.artistId)) continue;
    seen.add(work.artistId);
    rest.push(work);
  }
  return { hero, rest };
}
