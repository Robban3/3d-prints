import type { Category } from './types.ts';

export const signCategoryUpdateId = 'sign-category-hierarchy-2026-12-26';
const parent: Category = { id: 'skyltar', name: 'Skyltar', description: 'Personliga namnskyltar och övriga 3D-printade skyltar.' };
const nameSigns: Category = { id: 'namnbrickor-skyltar', name: 'Namnskyltar', description: 'Personliga namnskyltar och namnbrickor för hem och verksamhet.', parentId: parent.id };
const others: Category = { id: 'ovriga-skyltar', name: 'Övriga skyltar', description: 'Skyltar med egna budskap, för hem, fest och verksamhet.', parentId: parent.id };

/** One-time migration: retain existing products, IDs, custom descriptions and other categories. */
export function updateSignHierarchy<T extends { categories: Category[]; appliedUpdates?: string[] }>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(signCategoryUpdateId)) return catalog;
  const categories = [...catalog.categories];
  for (const category of [parent, nameSigns, others]) {
    const index = categories.findIndex(entry => entry.id === category.id);
    if (index < 0) categories.push({ ...category });
    else {
      const existing = categories[index]!;
      categories[index] = { ...existing, name: category.name, parentId: category.parentId,
        description: existing.description === 'Personliga namnbrickor, dörrskyltar och skyltar för hem och verksamhet.' ? category.description : existing.description };
    }
  }
  return { ...catalog, categories, appliedUpdates: [...(catalog.appliedUpdates ?? []), signCategoryUpdateId] };
}

/** The allowed category IDs for a result set; a parent includes its descendants. */
export function categoryProductIds(categories: Category[], id: string): Set<string> {
  const ids = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const category of categories) {
      if (category.parentId && ids.has(category.parentId) && !ids.has(category.id)) {
        ids.add(category.id); changed = true;
      }
    }
  }
  return ids;
}
