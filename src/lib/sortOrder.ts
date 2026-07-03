/** Tri catalogue admin (sort_order asc, puis titre). */
export function sortBySortOrder<T extends { sortOrder: number; title: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.title.localeCompare(b.title, 'fr');
  });
}
