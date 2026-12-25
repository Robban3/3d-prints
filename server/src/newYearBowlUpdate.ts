import { parseProductInput } from './catalogValidation.ts';
import type { Category, Material, Product } from './types.ts';

export const newYearBowlUpdateId = 'shop-nyar-artdeco-skal-2027-2026-12-25';
export const newYearBowlSlug = 'nyar-artdeco-skal-2027';
export const newYearBowlProductId = 'p-nyar-artdeco-skal-2027';

// Only this explicitly approved product is added. Never replace the live R2
// catalog with a seed, and never overwrite an existing seller-edited listing.
const draft = {
  "slug": "nyar-artdeco-skal-2027",
  "name": "Happy New Year 2027 – art déco-skål",
  "tagline": "En tidlös nyårsdetalj i elfenben och champagneguld.",
  "description": "Fira in 2027 med en elegant, oval dekorationsskål inspirerad av art déco. Fyllig, guldfärgad skrivstil som följer skålens bakre rundning, detaljerad solfjädersrelief och guldfärgade kantlister mot elfenbensvit botten ger festbordet ett exklusivt uttryck. Skålen tillverkas i ett sammanhängande stycke med två filamentfärger, utan limning. Passar som dekorationsskål för exempelvis individuellt förpackat godis. Ej avsedd för direktkontakt med livsmedel. Produktbilden är en designvisualisering från den faktiska 3D-modellen; färgåtergivningen kan variera något. Modellmått: ca 25 × 16,14 × 10,6 cm. Beställningsvara: leveranstid bekräftas före produktion.",
  "colors": [
    "Elfenbensvit / champagneguld"
  ],
  "category": "nyar",
  "material": "pla",
  "finish": "Matt / Silk-guld",
  "price": 599,
  "stock": 0,
  "productionEstimated": true,
  "specificationsPending": false,
  "dimensions": {
    "width": 250,
    "depth": 161.4,
    "height": 106.0
  },
  "dimensionsEstimated": false,
  "dimensionsNote": "Mått från färdig digital 3D-modell; verklig utskrift ej uppmätt.",
  "printTimeHours": 18.433333333333334,
  "weightGrams": 251,
  "published": true,
  "featured": false,
  "rating": 0,
  "reviewCount": 0,
  "art": {
    "shape": "organizer",
    "tone": "benvit"
  },
  "highlights": [
    "Happy New Year 2027 i fyllig, guldfärgad skrivstil som följer skålens bakre kant",
    "Detaljerad art déco-relief och guldkanter",
    "25 cm bred, printad i ett stycke",
    "Beställningsvara – leveranstid meddelas före produktion"
  ],
  "productionNote": "Kontrollslicad på Bambu Lab A2L med 0,4 mm munstycke och 0,16 mm lager: beräknad printtid 18 tim 26 min, beräknad produktvikt ca 251 g (total filamentåtgång ca 331 g inklusive stöd och färgbyten). Faktisk provutskrift återstår.",
  "image": {
    "id": "41436ad0e8e153e2101671d3f668637f",
    "fileName": "nyar-artdeco-skal-2027.webp"
  }
};

interface NewYearBowlCatalog {
  categories: Category[];
  materials: Material[];
  products: Product[];
  appliedUpdates?: string[];
}

/** One-time additive catalog migration; seller edits and deletions win. */
export function updateNewYearBowl<T extends NewYearBowlCatalog>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(newYearBowlUpdateId)) return catalog;
  if (!catalog.categories.some(entry => entry.id === 'nyar') || !catalog.materials.some(entry => entry.id === 'pla')) return catalog;

  const appliedUpdates = [...(catalog.appliedUpdates ?? []), newYearBowlUpdateId];
  if (catalog.products.some(entry => entry.slug === newYearBowlSlug)) {
    // An owner-created entry already exists; preserve every field and prevent
    // this deployment from recreating it if subsequently deleted.
    return { ...catalog, appliedUpdates };
  }
  if (catalog.products.some(entry => entry.id === newYearBowlProductId)) {
    // ID collision would corrupt the association with orders/stock: fail closed.
    return catalog;
  }
  const input = parseProductInput(draft, {
    categoryIds: catalog.categories.map(entry => entry.id),
    materialIds: catalog.materials.map(entry => entry.id),
  });
  const image = input.image;
  if (!image) throw new Error('Nyårsskålens produktbild saknas.');
  const product: Product = {
    ...input,
    id: newYearBowlProductId,
    articleKey: 'migration:nyar-artdeco-skal-2027',
    image: { ...image, url: `/images/catalog-seed/${image.id}.webp` },
  };
  return { ...catalog, products: [...catalog.products, product], appliedUpdates };
}
