import { isQuoteOnlyProduct } from './productAvailability.ts';
import type {
  ArtShape,
  ArtTone,
  Category,
  Material,
  Product,
  ProductVariantOption,
  QualityLevel,
} from './types.ts';

/**
 * Validering av det som matas in i adminpanelen. Samma regler gäller oavsett om
 * en produkt skapas eller ändras, och felen pekas ut per fält så att formuläret
 * kan visa dem där de hör hemma.
 */
export class ProductInputError extends Error {
  readonly fields: Record<string, string>;

  constructor(fields: Record<string, string>) {
    super('Kontrollera fälten');
    this.name = 'ProductInputError';
    this.fields = fields;
  }
}

export const ART_SHAPES: ArtShape[] = [
  'planter',
  'headphoneStand',
  'organizer',
  'dragon',
  'moonLamp',
  'penHolder',
  'wallHook',
  'coffeeDripper',
  'diceTower',
  'phoneStand',
  'cableClip',
  'spiralVase',
  'nexoVase',
  'gearFidget',
  'spiceShelf',
];

export const ART_TONES: ArtTone[] = ['grafit', 'benvit', 'stal', 'bla'];

type Rec = Record<string, unknown>;

function asRecord(value: unknown): Rec {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function num(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => text(entry)).filter((entry) => entry.length > 0);
}

/** Gör en webbadressvänlig variant av ett namn, med svenska tecken översatta. */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/å|ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/é/g, 'e')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function parseSizes(value: unknown, errors: Record<string, string>): ProductVariantOption[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    errors.sizes = 'Storlekarna kunde inte tolkas.';
    return undefined;
  }
  if (value.length === 0) return undefined;

  const sizes: ProductVariantOption[] = [];
  const seen = new Set<string>();
  value.forEach((entry, index) => {
    const raw = asRecord(entry);
    const name = text(raw.name);
    const id = text(raw.id) || slugify(name);
    const priceDelta = num(raw.priceDelta ?? 0);

    if (!name) {
      errors[`sizes.${index}.name`] = 'Storleken behöver ett namn.';
      return;
    }
    if (!id) {
      errors[`sizes.${index}.id`] = 'Storleken behöver ett id.';
      return;
    }
    if (seen.has(id)) {
      errors[`sizes.${index}.id`] = 'Två storlekar kan inte ha samma id.';
      return;
    }
    if (!Number.isFinite(priceDelta)) {
      errors[`sizes.${index}.priceDelta`] = 'Pristillägget måste vara ett tal.';
      return;
    }
    seen.add(id);
    let dimensions: ProductVariantOption['dimensions'];
    if (raw.dimensions !== undefined) {
      const d = asRecord(raw.dimensions);
      dimensions = { width: num(d.width), depth: num(d.depth), height: num(d.height) };
      if (Object.values(dimensions).some(value => !(value > 0 && value <= 2000))) errors[`sizes.${index}.dimensions`] = 'Storlekens mått ska vara mellan 1 och 2000 mm.';
      dimensions = { width: Math.round(dimensions.width), depth: Math.round(dimensions.depth), height: Math.round(dimensions.height) };
    }
    const production: Pick<ProductVariantOption, 'weightGrams' | 'printTimeHours'> = {};
    for (const [field, maximum] of [['weightGrams', 50000], ['printTimeHours', 500]] as const) {
      if (raw[field] === undefined) continue;
      const value = num(raw[field]);
      if (!(value > 0 && value <= maximum)) errors[`sizes.${index}.${field}`] = 'Ange ett positivt produktionsvärde inom tillåten gräns.';
      production[field] = field === 'weightGrams' ? Math.round(value) : value;
    }
    sizes.push({ id, name, priceDelta: Math.round(priceDelta), ...(dimensions ? { dimensions } : {}), ...production });
  });

  return sizes.length > 0 ? sizes : undefined;
}

export interface ProductInputOptions {
  /** Kategorierna som finns just nu – produkten måste höra till en av dem. */
  categoryIds: string[];
  /** Materialen som finns just nu. */
  materialIds: string[];
}

/**
 * Läser ett helt produktobjekt ur indata. Används både vid skapande och vid
 * ändring; vid ändring skickar klienten hela produkten tillbaka.
 */
export function parseProductInput(
  input: unknown,
  options: ProductInputOptions,
): Omit<Product, 'id'> {
  const raw = asRecord(input);
  const errors: Record<string, string> = {};

  const name = text(raw.name);
  if (name.length < 2) errors.name = 'Produkten behöver ett namn.';

  const slug = text(raw.slug) || slugify(name);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    errors.slug = 'Webbadressen får bara innehålla små bokstäver, siffror och bindestreck.';
  }

  const tagline = text(raw.tagline);
  if (tagline.length < 3) errors.tagline = 'Skriv en kort säljande rad.';

  const description = text(raw.description);
  if (description.length < 20) errors.description = 'Beskriv produkten med minst 20 tecken.';

  const category = text(raw.category);
  if (!options.categoryIds.includes(category)) {
    errors.category = 'Välj en kategori som finns.';
  }

  const quoteOnly = isQuoteOnlyProduct({ category, slug });
  const priceMissing = raw.price === undefined || raw.price === null ||
    (typeof raw.price === 'string' && !raw.price.trim());
  const price = quoteOnly && priceMissing ? 0 : num(raw.price);
  if (quoteOnly) {
    if (!Number.isInteger(price) || price < 0 || price > 100000) {
      errors.price = 'Ange ett helt pris mellan 0 och 100 000 kr. 0 betyder pris på förfrågan.';
    }
  } else if (!(price >= 1 && price <= 100000)) {
    errors.price = 'Priset ska vara mellan 1 och 100 000 kr.';
  }
  const discountPercent = quoteOnly || raw.discountPercent === undefined ? 0 : Number(raw.discountPercent);
  const saleReferencePrice = raw.saleReferencePrice === undefined || raw.saleReferencePrice === null ? undefined : Number(raw.saleReferencePrice);
  if (!Number.isInteger(discountPercent) || discountPercent < 0 || discountPercent > 99) errors.discountPercent = 'Ange en hel rabatt mellan 1 och 99 %, eller 0 för ingen rabatt.';
  if (discountPercent > 0 && (saleReferencePrice === undefined || !Number.isFinite(saleReferencePrice) || saleReferencePrice < 1 || saleReferencePrice > price)) errors.saleReferencePrice = 'Ange verifierat lägsta pris de senaste 30 dagarna, högst produktens ordinarie pris.';
  if (discountPercent > 0 && saleReferencePrice !== undefined && Array.isArray(raw.sizes)) {
    for (const entry of raw.sizes) {
      const reference = saleReferencePrice + num(asRecord(entry).priceDelta ?? 0);
      const reduced = Math.round(reference * (1 - discountPercent / 100));
      if (!(reference > 0 && reduced >= 1 && reduced < reference)) errors.discountPercent = 'Rabatten måste ge ett lägre pris på minst 1 kr för varje storlek.';
    }
  }
  if (discountPercent > 0 && saleReferencePrice !== undefined && !(Math.round(saleReferencePrice * (1 - discountPercent / 100)) >= 1 && Math.round(saleReferencePrice * (1 - discountPercent / 100)) < saleReferencePrice)) errors.discountPercent = 'Rabatten måste ge ett lägre pris på minst 1 kr.';

  const material = text(raw.material);
  if (!options.materialIds.includes(material)) errors.material = 'Välj ett material som finns.';

  const rawFinish = text(raw.finish) || 'Matt';
  const finish = /^(matte|matt)$/i.test(rawFinish) ? 'Matt' : rawFinish;

  const printTimeHours = num(raw.printTimeHours);
  const pending = raw.specificationsPending === true;
  if (!(printTimeHours >= (pending ? 0 : Number.EPSILON) && printTimeHours <= 500)) {
    errors.printTimeHours = 'Printtiden ska vara mellan 0 och 500 timmar.';
  }

  const dimensionsRaw = asRecord(raw.dimensions);
  const dimensions = {
    width: num(dimensionsRaw.width),
    depth: num(dimensionsRaw.depth),
    height: num(dimensionsRaw.height),
  };
  for (const [key, value] of Object.entries(dimensions)) {
    if (!(value >= (pending ? 0 : Number.EPSILON) && value <= 2000)) {
      errors[`dimensions.${key}`] = 'Måttet ska vara mellan 1 och 2000 mm.';
    }
  }

  const weightGrams = num(raw.weightGrams);
  if (!(weightGrams >= (pending ? 0 : Number.EPSILON) && weightGrams <= 50000)) {
    errors.weightGrams = 'Vikten ska vara mellan 1 och 50 000 gram.';
  }

  const colors = stringList(raw.colors);
  if (colors.length === 0) errors.colors = 'Ange minst en färg.';

  const parsedSizes = parseSizes(raw.sizes, errors);
  const sizes = quoteOnly ? parsedSizes?.map(size => ({ ...size, priceDelta: 0 })) : parsedSizes;
  const highlights = stringList(raw.highlights);

  const stock = Math.round(num(raw.stock ?? 0));
  if (!(Number.isFinite(stock) && stock >= 0 && stock <= 100000)) {
    errors.stock = 'Lagersaldot ska vara mellan 0 och 100 000.';
  }

  const rating = num(raw.rating ?? 0);
  if (!(rating >= 0 && rating <= 5)) errors.rating = 'Betyget ska vara mellan 0 och 5.';

  const reviewCount = Math.round(num(raw.reviewCount ?? 0));
  if (!(Number.isFinite(reviewCount) && reviewCount >= 0)) {
    errors.reviewCount = 'Antalet omdömen kan inte vara negativt.';
  }

  // Bilden är valfri; saknas den ritas den genererade illustrationen i stället.
  const imageRaw = asRecord(raw.image);
  const imageId = text(imageRaw.id);
  let image: Product['image'];
  if (imageId) {
    if (!/^[0-9a-f]{32}$/.test(imageId)) {
      errors['image.id'] = 'Bilden kunde inte kopplas. Ladda upp den igen.';
    } else {
      image = {
        id: imageId,
        url: `/api/uploads/${imageId}`,
        fileName: text(imageRaw.fileName).slice(0, 200) || 'produktbild',
      };
    }
  }

  const art = asRecord(raw.art);
  const variantImages: NonNullable<Product['variantImages']> = [];
  if (raw.variantImages !== undefined && !Array.isArray(raw.variantImages)) errors.variantImages = 'Variantbilderna kunde inte tolkas.';
  const combinations = new Set<string>();
  for (const [index, entry] of (Array.isArray(raw.variantImages) ? raw.variantImages : []).entries()) {
    const variant = asRecord(entry);
    const color = text(variant.color);
    const size = text(variant.size);
    const picture = asRecord(variant.image);
    const id = text(picture.id);
    const key = JSON.stringify([color, size]);
    if (!colors.includes(color) || (size && !sizes?.some(option => option.id === size)) || !/^[0-9a-f]{32}$/.test(id) || combinations.has(key)) {
      errors[`variantImages.${index}`] = 'Välj en befintlig färg och storlek samt en giltig bild. Varje kombination får bara ha en bild.';
      continue;
    }
    combinations.add(key);
    variantImages.push({ color, ...(size ? { size } : {}), image: { id, url: `/api/uploads/${id}`, fileName: text(picture.fileName).slice(0, 200) || 'variantbild' } });
  }
  const galleryImages: NonNullable<Product['galleryImages']> = [];
  if (raw.galleryImages !== undefined && (!Array.isArray(raw.galleryImages) || raw.galleryImages.length > 12)) errors.galleryImages = 'Välj högst tolv extra produktbilder.';
  const galleryIds = new Set(imageId ? [imageId] : []);
  for (const [index, entry] of (Array.isArray(raw.galleryImages) ? raw.galleryImages.slice(0, 12) : []).entries()) {
    const picture = asRecord(entry);
    const id = text(picture.id);
    const label = text(picture.label).slice(0, 100);
    if (!/^[0-9a-f]{32}$/.test(id) || !label || galleryIds.has(id)) {
      errors[`galleryImages.${index}`] = 'Välj en unik, giltig produktbild och ange en bildtext.';
      continue;
    }
    galleryIds.add(id);
    galleryImages.push({ id, label, url: `/api/uploads/${id}`, fileName: text(picture.fileName).slice(0, 200) || 'produktbild' });
  }
  const shape = text(art.shape);
  const tone = text(art.tone);
  if (!ART_SHAPES.includes(shape as ArtShape)) errors['art.shape'] = 'Välj en form som finns.';
  if (!ART_TONES.includes(tone as ArtTone)) errors['art.tone'] = 'Välj en yta som finns.';

  if (Object.keys(errors).length > 0) throw new ProductInputError(errors);

  return {
    slug,
    name,
    tagline,
    description,
    category: category as Product['category'],
    price: Math.round(price),
    discountPercent,
    saleReferencePrice: discountPercent > 0 ? saleReferencePrice : undefined,
    material: material as Product['material'],
    finish,
    printTimeHours,
    dimensions: {
      width: Math.round(dimensions.width),
      depth: Math.round(dimensions.depth),
      height: Math.round(dimensions.height),
    },
    weightGrams: Math.round(weightGrams),
    colors,
    ...(sizes ? { sizes } : {}),
    optionLabel: text(raw.optionLabel).slice(0, 60) || 'Storlek',
    highlights,
    stock,
    rating: Math.round(rating * 10) / 10,
    reviewCount,
    featured: raw.featured === true,
    published: raw.published !== false,
    specificationsPending: pending && [printTimeHours, weightGrams, ...Object.values(dimensions)].some(value => value === 0),
    dimensionsEstimated: raw.dimensionsEstimated === true,
    dimensionsNote: text(raw.dimensionsNote).slice(0, 500),
    productionEstimated: raw.productionEstimated === true,
    productionNote: text(raw.productionNote).slice(0, 700),
    ...(image ? { image } : {}),
    ...(Object.hasOwn(raw, 'variantImages') ? { variantImages } : {}),
    ...(Object.hasOwn(raw, 'galleryImages') ? { galleryImages } : {}),
    art: { shape: shape as ArtShape, tone: tone as ArtTone },
  };
}

export function parseCategoryInput(input: unknown, existingId?: string): Category {
  const raw = asRecord(input);
  const errors: Record<string, string> = {};

  const name = text(raw.name);
  if (name.length < 2) errors.name = 'Kategorin behöver ett namn.';

  // Vid ändring ligger id:t fast; vid skapande härleds det ur namnet.
  const id = existingId ?? (text(raw.id) || slugify(name));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    errors.id = 'Id:t får bara innehålla små bokstäver, siffror och bindestreck.';
  }

  const description = text(raw.description);
  if (description.length < 5) errors.description = 'Beskriv kategorin kort.';

  if (Object.keys(errors).length > 0) throw new ProductInputError(errors);

  return { id: id as Category['id'], name, description };
}

export function parseMaterialInput(input: unknown, existingId?: string): Material {
  const raw = asRecord(input);
  const errors: Record<string, string> = {};

  const name = text(raw.name);
  if (name.length < 1) errors.name = 'Materialet behöver ett namn.';

  const id = existingId ?? (text(raw.id) || slugify(name));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    errors.id = 'Id:t får bara innehålla små bokstäver, siffror och bindestreck.';
  }

  const priceFactor = num(raw.priceFactor);
  if (!(priceFactor >= 0.1 && priceFactor <= 20)) {
    errors.priceFactor = 'Prisfaktorn ska vara mellan 0,1 och 20.';
  }

  const description = text(raw.description);
  if (description.length < 10) errors.description = 'Beskriv materialet kort.';

  const traits = Array.isArray(raw.traits)
    ? raw.traits.map((entry) => text(entry)).filter((entry) => entry.length > 0)
    : [];

  if (Object.keys(errors).length > 0) throw new ProductInputError(errors);

  return {
    id,
    name,
    priceFactor: Math.round(priceFactor * 100) / 100,
    description,
    traits,
  };
}

export function parseQualityInput(input: unknown, existingId?: string): QualityLevel {
  const raw = asRecord(input);
  const errors: Record<string, string> = {};

  const name = text(raw.name);
  if (name.length < 1) errors.name = 'Kvalitetsnivån behöver ett namn.';

  const id = existingId ?? (text(raw.id) || slugify(name));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    errors.id = 'Id:t får bara innehålla små bokstäver, siffror och bindestreck.';
  }

  const layerHeightMm = num(raw.layerHeightMm);
  if (!(layerHeightMm > 0 && layerHeightMm <= 2)) {
    errors.layerHeightMm = 'Lagerhöjden ska vara mellan 0 och 2 mm.';
  }

  const timeFactor = num(raw.timeFactor);
  if (!(timeFactor >= 0.1 && timeFactor <= 20)) {
    errors.timeFactor = 'Tidsfaktorn ska vara mellan 0,1 och 20.';
  }

  const description = text(raw.description);
  if (description.length < 5) errors.description = 'Beskriv nivån kort.';

  if (Object.keys(errors).length > 0) throw new ProductInputError(errors);

  return {
    id,
    name,
    layerHeightMm: Math.round(layerHeightMm * 1000) / 1000,
    timeFactor: Math.round(timeFactor * 100) / 100,
    description,
  };
}
