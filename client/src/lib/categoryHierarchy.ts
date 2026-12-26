type CategoryNode = { id: string; name: string; parentId?: string };

export function categoryGroups<T extends CategoryNode>(categories: T[]) {
  const known = new Set(categories.map(category => category.id));
  return categories.filter(category => !category.parentId || !known.has(category.parentId)).map(category => ({
    category,
    children: categories.filter(child => child.parentId === category.id),
  }));
}

export const signCategoryIds = new Set(['skyltar', 'namnbrickor-skyltar', 'ovriga-skyltar']);
