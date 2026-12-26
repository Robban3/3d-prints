import { nameSignUpdateId } from '../src/nameSignUpdate.ts';
import { strict as assert } from 'node:assert';
import { it } from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { categories, products } from '../src/data/products.ts';
import { materials, qualities } from '../src/data/materials.ts';
import { categoryUpdateId } from '../src/categoryUpdate.ts';
import { newYearBowlUpdateId } from '../src/newYearBowlUpdate.ts';
import { clickerUpdateId } from '../src/clickerUpdate.ts';
import { helixUpdateId, helixDraftPublishUpdateId, publishHelixDraft, helixDraftArticleNumber } from '../src/helixUpdate.ts';
import { allProducts, publishedProducts, updateProduct, deleteProduct, resetCatalogCache } from '../src/catalog.ts';
import { parseOrderLines } from '../src/validation.ts';
import { reserve, release, stockFor, resetStockCache } from '../src/stock.ts';
import type { Product } from '../src/types.ts';

const hidden = (): Product => ({
  ...structuredClone(products[0]!),
  id: 'existing-owner-draft',
  slug: 'helix-fruktskal',
  name: 'Helix – fruktskål',
  tagline: 'Ej färdig ännu',
  description: 'Säljarens gamla opublicerade utkast.',
  category: 'kok',
  price: 1,
  stock: 0,
  material: 'petg',
  published: false,
  specificationsPending: true,
  productionNote: 'Placeholder',
  printTimeHours: 0,
  weightGrams: 0,
  dimensions: { width: 0, depth: 0, height: 0 },
  colors: ['Röd / vit'],
  articleKey: 'existing-helix-owner-identity',
  articleNumber: helixDraftArticleNumber,
  articles: [{ color: 'Röd / vit', articleNumber: helixDraftArticleNumber + '-001' }],
  image: { id: 'a'.repeat(32), url: '/api/uploads/' + 'a'.repeat(32), fileName: 'IMG_0741.png' },
  sizes: undefined,
});
const fixture = () => ({
  products: [structuredClone({ ...products[0]!, price: 888 }), hidden()],
  categories: structuredClone(categories),
  materials: structuredClone(materials),
  qualities: structuredClone(qualities),
  appliedUpdates: ['shop-ovriga-skyltar-2026-12-26', categoryUpdateId, nameSignUpdateId, newYearBowlUpdateId, helixUpdateId, clickerUpdateId, 'older-seller-update'],
});

it('publishes the exact hidden 1kr draft with the existing identity, approved price, estimated time and both photos', () => {
  const prior = fixture();
  const actual = publishHelixDraft(prior);
  assert.equal(actual.products.length, prior.products.length);
  assert.equal(actual.products[0], prior.products[0]);
  assert.equal(actual.categories, prior.categories);
  assert.equal(actual.materials, prior.materials);
  assert.equal(actual.qualities, prior.qualities);
  assert.deepEqual(actual.appliedUpdates, [...prior.appliedUpdates, helixDraftPublishUpdateId]);
  const listing = actual.products[1]!;
  assert.equal(listing.id, prior.products[1]?.id);
  assert.equal(listing.articleNumber, helixDraftArticleNumber);
  assert.equal(listing.articleKey, prior.products[1]?.articleKey);
  assert.equal(listing.slug, 'helix-fruktskal');
  assert.equal(listing.price, 599);
  assert.equal(listing.published, true);
  assert.equal(listing.stock, 0);
  assert.equal(listing.printTimeHours, 72);
  assert.equal(listing.productionEstimated, true);
  assert.match(listing.productionNote ?? '', /tillverkarens uppgift/);
  assert.equal(listing.material, prior.products[1]?.material);
  assert.equal(listing.specificationsPending, true);
  assert.equal(listing.reviewCount, prior.products[1]?.reviewCount);
  assert.equal(listing.featured, prior.products[1]?.featured);
  assert.deepEqual(listing.dimensions, { width: 0, depth: 0, height: 0 });
  assert.equal(listing.weightGrams, 0);
  assert.match(listing.description, /Ej avsedd för direktkontakt med livsmedel/);
  assert.deepEqual(listing.colors, ['Svart / guld']);
  assert.equal(listing.image?.url, '/images/catalog-seed/98bd6f0ed4e54a04988f1ff8e099be70.webp');
  assert.equal(listing.galleryImages?.[0]?.url, '/images/catalog-seed/ab43d6070eac4bda9c0f1f88b2d8bece.webp');
  assert.equal(listing.galleryImages?.[0]?.label, 'Originalfoto');
  assert.equal(publishHelixDraft(actual), actual);
});

it('does not duplicate missing records, overwrite seller edits, or republish after deletion', () => {
  const prior = fixture();
  const without = { ...prior, products: prior.products.slice(0, 1) };
  assert.equal(publishHelixDraft(without), without);
  for (const patch of [
    { slug: 'own-helix' }, { articleNumber: 'FL-P-0099' },
    { price: 699 }, { published: true }, { printTimeHours: 12 },
    { stock: 1 }, { specificationsPending: false },
    { image: { ...prior.products[1]!.image!, fileName: 'new-seller-photo.png' } },
  ] satisfies Partial<Product>[]) {
    const changed = { ...prior, products: [prior.products[0]!, { ...prior.products[1]!, ...patch }] };
    assert.equal(publishHelixDraft(changed), changed);
  }
  const duplicate = { ...prior, products: [...prior.products, { ...hidden(), id: 'duplicate' }] };
  assert.equal(publishHelixDraft(duplicate), duplicate);
  const completed = publishHelixDraft(prior);
  const deleted = { ...completed, products: completed.products.slice(0, 1) };
  assert.equal(publishHelixDraft(deleted), deleted);
});

it('persists update and backup, keeps FL-P-0080 in article registry, allows direct purchase with no stock, and never resets later admin changes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'formlabb-helix-existing-'));
  const keys = ['CATALOG_STORE', 'ARTICLE_STORE', 'STOCK_STORE'] as const;
  const previous = keys.map(key => process.env[key]);
  const path = join(directory, 'catalog.json');
  process.env.CATALOG_STORE = path;
  process.env.ARTICLE_STORE = join(directory, 'articles.json');
  process.env.STOCK_STORE = join(directory, 'stock.json');
  resetCatalogCache(); resetStockCache();
  try {
    const prior = fixture();
    await writeFile(path, JSON.stringify(prior), 'utf8');
    await writeFile(process.env.ARTICLE_STORE!, JSON.stringify({ version: 1, entries: {
      'product:existing-helix-owner-identity': helixDraftArticleNumber,
      'variant:existing-helix-owner-identity:["Röd / vit",""]': helixDraftArticleNumber + '-001',
    } }), 'utf8');
    const listing = (await publishedProducts()).find(product => product.slug === 'helix-fruktskal')!;
    assert.equal(listing.id, prior.products[1]?.id);
    assert.equal(listing.articleNumber, helixDraftArticleNumber);
    assert.equal(listing.articleKey, prior.products[1]?.articleKey);
    assert.equal(listing.articles?.[0]?.articleNumber, helixDraftArticleNumber + '-002');
    assert.equal((await allProducts()).length, prior.products.length);
    assert.deepEqual(JSON.parse(await readFile(path + '.before-helix-existing-draft-publish.json', 'utf8')), JSON.parse(JSON.stringify(prior)));
    const lines = await parseOrderLines([{ productId: listing.id, quantity: 1, unitPrice: 1 }]);
    assert.equal(lines[0]?.unitPrice, 599);
    assert.equal(lines[0]?.madeToOrder, true);
    assert.equal(lines[0]?.productionSpecs?.printTimeHours, 72);
    assert.equal(lines[0]?.productionSpecs?.estimated, true);
    await reserve(lines); assert.equal(await stockFor(listing.id), 0);
    await release(lines); assert.equal(await stockFor(listing.id), 0);
    await updateProduct(listing.id, { price: 777, published: false });
    resetCatalogCache();
    assert.equal((await allProducts()).find(p => p.id === listing.id)?.price, 777);
    assert.equal((await allProducts()).find(p => p.id === listing.id)?.published, false);
    await deleteProduct(listing.id);
    resetCatalogCache();
    assert.ok(!(await allProducts()).some(p => p.slug === 'helix-fruktskal'));
    assert.ok(JSON.parse(await readFile(path, 'utf8')).appliedUpdates.includes(helixDraftPublishUpdateId));
  } finally {
    keys.forEach((key, index) => {
      const value = previous[index];
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    });
    resetCatalogCache(); resetStockCache();
    await rm(directory, { recursive: true, force: true });
  }
});
