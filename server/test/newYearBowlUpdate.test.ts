import { nameSignUpdateId } from '../src/nameSignUpdate.ts';
import { clickerUpdateId } from '../src/clickerUpdate.ts';
import { strict as assert } from 'node:assert';
import { after, before, it } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { products, categories } from '../src/data/products.ts';
import { materials, qualities } from '../src/data/materials.ts';
import { categoryUpdateId } from '../src/categoryUpdate.ts';
import { allProducts, updateProduct, deleteProduct, resetCatalogCache } from '../src/catalog.ts';
import { updateNewYearBowl, newYearBowlSlug, newYearBowlUpdateId, newYearBowlProductId } from '../src/newYearBowlUpdate.ts';
import { helixUpdateId } from '../src/helixUpdate.ts';
import { stockFor, resetStockCache } from '../src/stock.ts';
import { parseOrderLines } from '../src/validation.ts';
import type { Product } from '../src/types.ts';

let directory: string;
const previousCatalog = process.env.CATALOG_STORE;
const previousStock = process.env.STOCK_STORE;
before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'formlabb-nyar-bowl-'));
  process.env.CATALOG_STORE = join(directory, 'catalog.json');
  process.env.STOCK_STORE = join(directory, 'stock.json');
  resetCatalogCache();
  resetStockCache();
});
after(async () => {
  if (previousCatalog === undefined) delete process.env.CATALOG_STORE;
  else process.env.CATALOG_STORE = previousCatalog;
  if (previousStock === undefined) delete process.env.STOCK_STORE;
  else process.env.STOCK_STORE = previousStock;
  resetCatalogCache();
  resetStockCache();
  await rm(directory, { recursive: true, force: true });
});

const fixture = () => ({
  products: [structuredClone({ ...products[0]!, price: 1234, description: 'Säljarens egen beskrivning som aldrig får ersättas.' })],
  categories: [...categories.filter(c => c.id !== 'nyar'), { id: 'nyar', name: 'Nyår', description: 'Säljarens egen nyårskategori.' }],
  materials: structuredClone(materials), qualities: structuredClone(qualities),
  appliedUpdates: ['shop-ovriga-skyltar-2026-12-26', categoryUpdateId, nameSignUpdateId, clickerUpdateId, helixUpdateId, 'older-seller-update'],
});

it('adds exactly one owner-approved item, preserves all pre-existing catalog data and is idempotent', () => {
  const prior = fixture();
  const actual = updateNewYearBowl(prior);
  assert.equal(actual.products.length, prior.products.length + 1);
  assert.deepEqual(actual.products.slice(0, -1), prior.products);
  assert.equal(actual.categories, prior.categories);
  assert.equal(actual.materials, prior.materials);
  assert.equal(actual.qualities, prior.qualities);
  assert.deepEqual(actual.appliedUpdates, [...prior.appliedUpdates, newYearBowlUpdateId]);
  const bowl = actual.products.at(-1)!;
  assert.equal(bowl.slug, newYearBowlSlug);
  assert.equal(bowl.id, newYearBowlProductId);
  assert.equal(bowl.category, 'nyar');
  assert.equal(bowl.price, 599);
  assert.equal(bowl.stock, 0);
  assert.equal(bowl.published, true);
  assert.equal(bowl.productionEstimated, true);
  assert.deepEqual(bowl.dimensions, { width: 250, depth: 161, height: 106 });
  assert.equal(bowl.weightGrams, 251);
  assert.equal(bowl.printTimeHours, 18 + 26/60);
  assert.match(bowl.productionNote ?? '', /331 g/);
  assert.match(bowl.description, /Ej avsedd för direktkontakt med livsmedel/);
  assert.ok(bowl.image?.url.startsWith('/images/catalog-seed/'));
  assert.equal(updateNewYearBowl(actual), actual);
});

it('does not overwrite an existing same-slug SKU or resurrect a seller-deleted SKU', () => {
  const prior = fixture();
  const own: Product = { ...prior.products[0]!, id:'seller-created', slug:newYearBowlSlug, price: 777, stock: 5, published:false };
  const existing = { ...prior, products: [...prior.products, own] };
  const actual = updateNewYearBowl(existing);
  assert.deepEqual(actual.products, existing.products);
  assert.ok(actual.appliedUpdates.includes(newYearBowlUpdateId));
  const removed = { ...actual, products: actual.products.filter(p => p.slug !== newYearBowlSlug) };
  assert.equal(updateNewYearBowl(removed), removed);
});

it('does not write or create a missing category, material or colliding product id', () => {
  const prior = fixture();
  const noCategory = { ...prior, categories: prior.categories.filter(c => c.id !== 'nyar') };
  assert.equal(updateNewYearBowl(noCategory), noCategory);
  const noMaterial = { ...prior, materials: prior.materials.filter(m => m.id !== 'pla') };
  assert.equal(updateNewYearBowl(noMaterial), noMaterial);
  const collision = { ...prior, products:[{ ...prior.products[0]!, id: newYearBowlProductId }] };
  assert.equal(updateNewYearBowl(collision), collision);
});

it('backs up the persisted original, allocates article identity, allows order, preserves edits and never reseeds deletion', async () => {
  const prior = fixture();
  const path = process.env.CATALOG_STORE!;
  await writeFile(path, JSON.stringify(prior), 'utf8');
  await writeFile(process.env.STOCK_STORE!, JSON.stringify({ [prior.products[0]!.id]: 7 }), 'utf8');
  const actual = await allProducts();
  const bowl = actual.find(product => product.slug === newYearBowlSlug)!;
  assert.equal(actual.length, prior.products.length + 1);
  assert.ok(bowl.articleNumber?.startsWith('FL-P-'));
  assert.equal(await stockFor(bowl.id), 0);
  assert.equal(await stockFor(prior.products[0]!.id), 7);
  const line = (await parseOrderLines([{ productId:bowl.id, quantity:1, unitPrice:1 }]))[0]!;
  assert.equal(line.unitPrice,599);
  assert.equal(line.madeToOrder,true);
  const backupPath = path + '.before-nyar-artdeco-skal-2027.json';
  assert.deepEqual(JSON.parse(await readFile(backupPath,'utf8')),prior);
  // A later admin edit may reconstruct a normal upload URL from the image id.
  const edited = await updateProduct(bowl.id, { price: 715, image: { ...bowl.image!, url: '/api/uploads/'+bowl.image!.id } });
  assert.equal(edited.image?.url,bowl.image?.url);
  resetCatalogCache();
  assert.equal((await allProducts()).find(product => product.id === bowl.id)?.price,715);
  await deleteProduct(bowl.id);
  resetCatalogCache();
  assert.ok(!(await allProducts()).some(product => product.slug === newYearBowlSlug));
  assert.deepEqual(JSON.parse(await readFile(backupPath,'utf8')),prior);
  assert.ok(JSON.parse(await readFile(path,'utf8')).appliedUpdates.includes(newYearBowlUpdateId));
});
