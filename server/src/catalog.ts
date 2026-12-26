import { mkdir, readFile as readDiskFile } from 'node:fs/promises';
import { readFile, writeFile } from './stateFiles.ts';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { categories as seedCategories, products as seedProducts } from './data/products.ts';
import { materials as seedMaterials, qualities as seedQualities } from './data/materials.ts';
import type { Category, Material, Product, QualityLevel } from './types.ts';
import { identifyProducts } from './articles.ts';
import { updateShopCategories } from './categoryUpdate.ts';
import { updateNewYearBowl } from './newYearBowlUpdate.ts';
import { updateHelix, publishHelixDraft } from './helixUpdate.ts';
import { updateClickers, updateClickerPrices } from './clickerUpdate.ts';
import { updateNameSigns } from './nameSignUpdate.ts';
import { updateOtherSigns } from './otherSignUpdate.ts';
import { updateSignPrices } from './signPriceUpdate.ts';
import { updateSignHierarchy } from './signCategoryUpdate.ts';

/**
 * Katalogen var tidigare en konstant som kompilerades in i servern. För att
 * sortimentet ska gå att redigera ligger den nu i en fil som läses in vid start
 * och skrivs om vid varje ändring. Första gången sås den från konstanten, så en
 * befintlig installation får samma sortiment som förut.
 */
const CATALOG_FILE = () => resolve(process.env.CATALOG_STORE ?? 'data/catalog.json');

interface CatalogFile {
  products: Product[];
  categories: Category[];
  materials: Material[];
  qualities: QualityLevel[];
  appliedUpdates?: string[];
}

let cache: CatalogFile | null = null;
let loading: Promise<CatalogFile> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

function seed(): CatalogFile {
  // Djupkopia, annars delar lagringen objekt med konstanten.
  return structuredClone({
    products: seedProducts,
    categories: seedCategories,
    materials: seedMaterials,
    qualities: seedQualities,
  });
}

async function load(): Promise<CatalogFile> {
  if (loading) return loading;
  if (cache) return cache;
  loading = loadCatalog().catch(error => { cache = null; throw error; }).finally(() => { loading = null; });
  return loading;
}

async function loadCatalog(): Promise<CatalogFile> {
  try {
    const raw = await readFile(CATALOG_FILE(), 'utf8');
    const parsed = JSON.parse(raw) as Partial<CatalogFile>;
    const fallback = seed();
    cache = {
      products: Array.isArray(parsed.products) ? parsed.products : fallback.products,
      categories: Array.isArray(parsed.categories) ? parsed.categories : fallback.categories,
      // Materialen tillkom senare – en äldre fil saknar dem och får standarden.
      materials: Array.isArray(parsed.materials) ? parsed.materials : fallback.materials,
      qualities: Array.isArray(parsed.qualities) ? parsed.qualities : fallback.qualities,
      appliedUpdates: Array.isArray(parsed.appliedUpdates) ? parsed.appliedUpdates : [],
    };
  } catch (error) {
    if (process.env.STATE_BUCKET && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    cache = process.env.CATALOG_SEED
      ? JSON.parse(await readDiskFile(process.env.CATALOG_SEED, 'utf8')) as CatalogFile
      : seed();
  }
  const categoryUpdate = updateShopCategories(cache!);
  if (categoryUpdate !== cache) {
    const backup = `${CATALOG_FILE()}.before-categories-2026-10-30.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(categoryUpdate);
  }
  const bowlUpdate = updateNewYearBowl(cache!);
  if (bowlUpdate !== cache) {
    // Existing remote data is preserved; keep the exact private, pre-update
    // catalog before atomically persisting the single new listing and marker.
    const backup = `${CATALOG_FILE()}.before-nyar-artdeco-skal-2027.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(bowlUpdate);
  }
  const helixUpdate = updateHelix(cache!);
  if (helixUpdate !== cache) {
    // Preserve the live pre-update catalog; add only Helix and the marker.
    const backup = `${CATALOG_FILE()}.before-helix-fruktskal.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(helixUpdate);
  }
  const helixDraftUpdate = publishHelixDraft(cache!);
  if (helixDraftUpdate !== cache) {
    // Preserve the exact pre-publication draft and all other catalog entries.
    const backup = `${CATALOG_FILE()}.before-helix-existing-draft-publish.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(helixDraftUpdate);
  }
  const clickerUpdate = updateClickers(cache!);
  if (clickerUpdate !== cache) {
    // Preserve all existing catalog data before adding the ten selected designs.
    const backup = `${CATALOG_FILE()}.before-klickers-2026-12-26.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(clickerUpdate);
  }
  const clickerPriceUpdate = updateClickerPrices(cache!);
  if (clickerPriceUpdate !== cache) {
    const backup = `${CATALOG_FILE()}.before-klicker-prices-2026-12-26.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(clickerPriceUpdate);
  }
  const nameSignUpdate = updateNameSigns(cache!);
  if (nameSignUpdate !== cache) {
    // Preserve all existing catalog entries before adding the selected signs.
    const backup = `${CATALOG_FILE()}.before-namnskyltar-exklusiv-v2-2026-12-26.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(nameSignUpdate);
  }
  const signHierarchy = updateSignHierarchy(cache!);
  if (signHierarchy !== cache) {
    const backup = `${CATALOG_FILE()}.before-sign-category-hierarchy-2026-12-26.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(signHierarchy);
  }
  const otherSignUpdate = updateOtherSigns(cache!);
  if (otherSignUpdate !== cache) {
    // Preserve all existing catalog entries before adding the selected signs.
    const backup = `${CATALOG_FILE()}.before-ovriga-skyltar-2026-12-26.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(otherSignUpdate);
  }
  const signPriceUpdate = updateSignPrices(cache!);
  if (signPriceUpdate !== cache) {
    const backup = `${CATALOG_FILE()}.before-sign-prices-2026-12-26.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist(signPriceUpdate);
  }
  // Unify older catalog spelling, including catalogs already stored in R2.
  const products = await identifyProducts(cache!.products.map((product) =>
    /^(matte|matt)$/i.test(product.finish.trim())
      ? { ...product, finish: 'Matt' }
      : product,
  ));
  if (JSON.stringify(products) !== JSON.stringify(cache!.products)) {
    // Keep the complete pre-migration catalog privately; existing R2 data is not replaced by a seed.
    const backup = `${CATALOG_FILE()}.before-articles.json`;
    try { await readFile(backup, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(backup), { recursive: true });
      await writeFile(backup, JSON.stringify(cache, null, 2), 'utf8');
    }
    await persist({ ...cache!, products });
  }
  return cache;
}

async function persist(data: CatalogFile): Promise<void> {
  await mkdir(dirname(CATALOG_FILE()), { recursive: true });
  await writeFile(CATALOG_FILE(), JSON.stringify(data, null, 2), 'utf8');
  cache = data;
}

export class CatalogError extends Error {
  readonly fields: Record<string, string>;
  readonly status: number;

  constructor(fields: Record<string, string>, status = 400) {
    super('Katalogen kunde inte uppdateras');
    this.name = 'CatalogError';
    this.fields = fields;
    this.status = status;
  }
}

/* ---------- Läsning ---------- */

/** Allt i katalogen, inklusive opublicerade utkast. */
export async function allProducts(): Promise<Product[]> {
  return [...(await load()).products];
}

/** Det kunderna ska se. */
export async function publishedProducts(): Promise<Product[]> {
  return (await load()).products.filter((product) => product.published !== false);
}

export async function findProduct(id: string): Promise<Product | undefined> {
  return (await load()).products.find((product) => product.id === id);
}

export async function findProductBySlug(slug: string): Promise<Product | undefined> {
  return (await load()).products.find((product) => product.slug === slug);
}

export async function allCategories(): Promise<Category[]> {
  return [...(await load()).categories];
}

export async function allMaterials(): Promise<Material[]> {
  return [...(await load()).materials];
}

export async function findMaterial(id: string): Promise<Material | undefined> {
  return (await load()).materials.find((material) => material.id === id);
}

export async function allQualities(): Promise<QualityLevel[]> {
  return [...(await load()).qualities];
}

export async function findQuality(id: string): Promise<QualityLevel | undefined> {
  return (await load()).qualities.find((quality) => quality.id === id);
}

/* ---------- Skrivning ---------- */

function nextProductId(existing: Product[]): string {
  // Behåller p-00N-formen så länge den räcker, annars ett slumpat id.
  const numbers = existing
    .map((product) => /^p-(\d+)$/.exec(product.id)?.[1])
    .filter((value): value is string => value !== undefined)
    .map(Number);
  const next = (numbers.length > 0 ? Math.max(...numbers) : 0) + 1;
  const candidate = `p-${String(next).padStart(3, '0')}`;
  return existing.some((product) => product.id === candidate)
    ? `p-${randomUUID().slice(0, 8)}`
    : candidate;
}

export async function createProduct(product: Omit<Product, 'id'>): Promise<Product> {
  return serialize(async () => {
    const data = await load();
    if (data.products.some((existing) => existing.slug === product.slug)) {
      throw new CatalogError({ slug: 'Det finns redan en produkt med den webbadressen.' }, 409);
    }
    const [created] = await identifyProducts([{ ...product, articleKey: randomUUID(), articleNumber: undefined, articles: undefined, id: nextProductId(data.products) }]);
    if (!created) throw new Error('Artikelnumret kunde inte skapas.');
    await persist({ ...data, products: [...data.products, created] });
    return created;
  });
}

export async function updateProduct(id: string, patch: Partial<Product>): Promise<Product> {
  return serialize(async () => {
    const data = await load();
    const index = data.products.findIndex((product) => product.id === id);
    if (index === -1) throw new CatalogError({ id: 'Produkten finns inte.' }, 404);

    if (patch.slug && data.products.some((p) => p.slug === patch.slug && p.id !== id)) {
      throw new CatalogError({ slug: 'Det finns redan en produkt med den webbadressen.' }, 409);
    }

    // Id:t är nyckeln i ordrar och lagersaldo och får aldrig bytas.
    const original = data.products[index]!;
    const image = original.image;
    const bundledImage = image && patch.image?.id === image.id
      && image.url === `/images/catalog-seed/${image.id}.webp`
      ? { ...patch.image, url: image.url }
      : undefined;
    // Keep the canonical bundled asset URL when the admin form validates an
    // existing extra photo back into an upload-ID URL.
    const galleryImages = patch.galleryImages?.map(photo => {
      const existing = original.galleryImages?.find(entry => entry.id === photo.id);
      return existing?.url === `/images/catalog-seed/${photo.id}.webp` ? { ...photo, url: existing.url } : photo;
    });
    const [updated] = await identifyProducts([{ ...original, ...patch, ...(bundledImage ? { image: bundledImage } : {}), ...(galleryImages !== undefined ? { galleryImages } : {}), id, articleKey: original.articleKey, articleNumber: original.articleNumber, articles: original.articles }]);
    if (!updated) throw new Error('Artikelnumret kunde inte uppdateras.');
    const products = [...data.products];
    products[index] = updated;
    await persist({ ...data, products });
    return updated;
  });
}

export async function deleteProduct(id: string): Promise<Product> {
  return serialize(async () => {
    const data = await load();
    const product = data.products.find((entry) => entry.id === id);
    if (!product) throw new CatalogError({ id: 'Produkten finns inte.' }, 404);
    await persist({ ...data, products: data.products.filter((entry) => entry.id !== id) });
    return product;
  });
}

export async function createCategory(category: Category): Promise<Category> {
  return serialize(async () => {
    const data = await load();
    if (data.categories.some((existing) => existing.id === category.id)) {
      throw new CatalogError({ id: 'Det finns redan en kategori med det id:t.' }, 409);
    }
    await persist({ ...data, categories: [...data.categories, category] });
    return category;
  });
}

export async function updateCategory(id: string, patch: Partial<Category>): Promise<Category> {
  return serialize(async () => {
    const data = await load();
    const index = data.categories.findIndex((category) => category.id === id);
    if (index === -1) throw new CatalogError({ id: 'Kategorin finns inte.' }, 404);
    const updated: Category = { ...data.categories[index]!, ...patch, id };
    const categories = [...data.categories];
    categories[index] = updated;
    await persist({ ...data, categories });
    return updated;
  });
}

export async function deleteCategory(id: string): Promise<Category> {
  return serialize(async () => {
    const data = await load();
    const category = data.categories.find((entry) => entry.id === id);
    if (!category) throw new CatalogError({ id: 'Kategorin finns inte.' }, 404);

    if (data.categories.some(entry => entry.parentId === id)) {
      throw new CatalogError({ id: 'Kategorin har underkategorier. Flytta eller ta bort dem först.' }, 409);
    }
    // En kategori med produkter i får inte försvinna under dem.
    const inUse = data.products.filter((product) => product.category === id);
    if (inUse.length > 0) {
      throw new CatalogError(
        {
          id: `Kategorin används av ${inUse.length} ${
            inUse.length === 1 ? 'produkt' : 'produkter'
          }. Flytta dem först.`,
        },
        409,
      );
    }

    await persist({ ...data, categories: data.categories.filter((entry) => entry.id !== id) });
    return category;
  });
}

export async function saveMaterial(material: Material): Promise<Material> {
  return serialize(async () => {
    const data = await load();
    const index = data.materials.findIndex((entry) => entry.id === material.id);
    const materials = [...data.materials];
    if (index === -1) materials.push(material);
    else materials[index] = material;
    await persist({ ...data, materials });
    return material;
  });
}

export async function deleteMaterial(id: string): Promise<Material> {
  return serialize(async () => {
    const data = await load();
    const material = data.materials.find((entry) => entry.id === id);
    if (!material) throw new CatalogError({ id: 'Materialet finns inte.' }, 404);

    // Ett material som produkter är satta i får inte försvinna under dem.
    const inUse = data.products.filter((product) => product.material === id);
    if (inUse.length > 0) {
      throw new CatalogError(
        {
          id: `Materialet används av ${inUse.length} ${
            inUse.length === 1 ? 'produkt' : 'produkter'
          }. Byt material på dem först.`,
        },
        409,
      );
    }
    if (data.materials.length === 1) {
      throw new CatalogError({ id: 'Det måste finnas minst ett material.' }, 409);
    }

    await persist({ ...data, materials: data.materials.filter((entry) => entry.id !== id) });
    return material;
  });
}

export async function saveQuality(quality: QualityLevel): Promise<QualityLevel> {
  return serialize(async () => {
    const data = await load();
    const index = data.qualities.findIndex((entry) => entry.id === quality.id);
    const qualities = [...data.qualities];
    if (index === -1) qualities.push(quality);
    else qualities[index] = quality;
    await persist({ ...data, qualities });
    return quality;
  });
}

export async function deleteQuality(id: string): Promise<QualityLevel> {
  return serialize(async () => {
    const data = await load();
    const quality = data.qualities.find((entry) => entry.id === id);
    if (!quality) throw new CatalogError({ id: 'Kvalitetsnivån finns inte.' }, 404);
    if (data.qualities.length === 1) {
      throw new CatalogError({ id: 'Det måste finnas minst en kvalitetsnivå.' }, 409);
    }
    await persist({ ...data, qualities: data.qualities.filter((entry) => entry.id !== id) });
    return quality;
  });
}

/** Bara för tester – tvingar fram en omläsning från disk. */
export function resetCatalogCache(): void {
  cache = null;
  loading = null;
}
