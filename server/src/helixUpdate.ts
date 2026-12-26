import { parseProductInput } from './catalogValidation.ts';
import { helixSlug } from './productAvailability.ts';
import type { Category, Material, Product } from './types.ts';

export const helixUpdateId = 'shop-helix-fruktskal-2026-12-26';
export const helixProductId = 'p-helix-fruktskal';

const draft = {
  slug: helixSlug,
  name: 'Helix – dekorationsskål i svart och guld',
  tagline: 'Tvinnade svarta och guldfärgade band i en skulptural form.',
  description: 'Helix är en 3D-printad dekorationsskål med svängda guldfärgade band mot svart stomme. Passar som blickfång på bordet, till dekor eller individuellt förpackat innehåll. Ej avsedd för direktkontakt med livsmedel. Huvudbilden är baserad på foto av ett utskrivet exemplar, med digitalt bearbetad studiobakgrund. Originalfotot finns också i bildgalleriet. Utskriften tar ungefär tre dygn per exemplar enligt tillverkarens uppgift. Beställningsvara: slutliga specifikationer och leveranstid bekräftas före produktion.',
  category: 'kok',
  price: 599,
  stock: 0,
  // Catalog requires a material identifier; PLA is the prototype's outer
  // material, and specificationsPending means final material is not promised.
  material: 'pla',
  finish: 'Fastställs före produktion',
  printTimeHours: 72,
  productionEstimated: true,
  productionNote: 'Cirka tre dygn per exemplar enligt tillverkarens uppgift. Inte verifierat genom kontrollslicning för kommande beställningar.',
  dimensions: { width: 0, depth: 0, height: 0 },
  weightGrams: 0,
  specificationsPending: true,
  colors: ['Svart / guld'],
  highlights: [
    'Skulpturala, tvinnade band i svart och guld',
    'Dekorationsskål – ej avsedd för direktkontakt med livsmedel',
    'Ungefär tre dygns utskrift per exemplar enligt tillverkarens uppgift',
    'Beställningsvara – leveranstid bekräftas före produktion',
  ],
  published: true,
  featured: false,
  rating: 0,
  reviewCount: 0,
  art: { shape: 'organizer', tone: 'grafit' },
  image: {
    id: '98bd6f0ed4e54a04988f1ff8e099be70',
    fileName: 'helix-produktbild.webp',
  },
  galleryImages: [{
    id: 'ab43d6070eac4bda9c0f1f88b2d8bece',
    label: 'Originalfoto',
    fileName: 'helix-originalfoto.webp',
  }],
};

interface HelixCatalog {
  categories: Category[];
  materials: Material[];
  products: Product[];
  appliedUpdates?: string[];
}

/** One-time additive catalog migration; seller edits and deletions win. */
export function updateHelix<T extends HelixCatalog>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(helixUpdateId)) return catalog;
  if (!catalog.categories.some(entry => entry.id === 'kok') || !catalog.materials.some(entry => entry.id === 'pla')) return catalog;

  const appliedUpdates = [...(catalog.appliedUpdates ?? []), helixUpdateId];
  // Catch seller-created Helix entries even with a differing slug. Mark the
  // migration as complete without altering their fields or repopulating later.
  if (catalog.products.some(entry => entry.slug === helixSlug || /\bhelix\b/i.test(entry.name) || /^helix(?:-|$)/i.test(entry.slug))) {
    return { ...catalog, appliedUpdates };
  }
  if (catalog.products.some(entry => entry.id === helixProductId)) return catalog;

  const input = parseProductInput(draft, {
    categoryIds: catalog.categories.map(entry => entry.id),
    materialIds: catalog.materials.map(entry => entry.id),
  });
  const image = input.image;
  if (!image) throw new Error('Helix produktbild saknas.');
  // Do not introduce optional undefined own properties which disappear after
  // JSON persistence. The made-to-order listing has no sale reference price.
  const { saleReferencePrice: _unused, ...fields } = input;
  const product: Product = {
    ...fields,
    id: helixProductId,
    articleKey: 'migration:helix-fruktskal',
    image: { ...image, url: `/images/catalog-seed/${image.id}.webp` },
    galleryImages: input.galleryImages?.map(photo => ({ ...photo, url: `/images/catalog-seed/${photo.id}.webp` })) ?? [],
  };
  return { ...catalog, products: [...catalog.products, product], appliedUpdates };
}
