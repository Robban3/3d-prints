import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

// Exercise the actual Workers HTMLRewriter, rather than a DOM mock.
const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import { storefrontSeo } from './cloudflare/seo.ts';
      import { categoryProductIds } from './server/src/signCategoryUpdate.ts';
      const base = {
        id: 'vase-1', slug: 'vas', name: 'Vas <Signe> & skål',
        description: 'En vas & en skål', tagline: 'Vas', price: 200,
        stock: 5, colors: ['vit'], category: 'inredning', image: { url: '/images/vas.webp' },
      };
      const products = [base,
        { ...base, id: 'large', slug: 'stor', price: 699 },
        { ...base, id: 'sale', slug: 'rea', price: 800, saleReferencePrice: 800, discountPercent: 50 },
        { ...base, id: 'personal', slug: 'namnornament', category: 'julkollektionen' },
        { ...base, id: 'personal-bauble', slug: 'julkula-med-namn', category: 'julkollektionen' },
        { ...base, id: 'empty', slug: 'slut', stock: 0 },
        { ...base, id: 'quote-only', slug: 'specialprodukt', category: 'specialbestallningar', price: 1900 },
        { ...base, id: 'helix-buy', slug: 'helix-fruktskal', category: 'kok', price: 599, stock: 0 },
        { ...base, id: 'nyar-buy', slug: 'nyar-midnight-flaskstall', category: 'nyar', price: 285, stock: 0 },
        { ...base, id: 'nyar-quote', slug: 'nyar-glasunderlagg', category: 'nyar', price: 0, stock: 0 },
        { ...base, id: 'clicker-quote', slug: 'klicker-cyber-reactor', category: 'klickers', price: 0, stock: 0 },
        { ...base, id: 'clicker-buy', slug: 'klicker-drakogat', category: 'klickers', price: 99, stock: 0 },
        { ...base, id: 'sign-quote', slug: 'namnskylt-art-deco', category: 'namnbrickor-skyltar', price: 149, stock: 0 },
        { ...base, id: 'other-sign-quote', slug: 'skylt-husnummer', category: 'ovriga-skyltar', price: 179, stock: 0 },
        { ...base, id: 'hidden', slug: 'dold', category: 'klickers', published: false },
        { ...base, id: 'no-image', slug: 'utan-bild', image: undefined },
      ];
      const categories = [
        { id:'inredning', name:'Hem & inredning', description:'För hemmet' },
        { id:'kok', name:'Kök & servering', description:'Kök' },
        { id:'nyar', name:'Nyår', description:'Fest' },
        { id:'julkollektionen', name:'Julkollektionen', description:'Jul' },
        { id:'specialbestallningar', name:'Specialbeställningar', description:'Offert' },
        { id:'klickers', name:'Klickers', description:'Taktila klickers' },
        { id:'skyltar', name:'Skyltar', description:'Skyltar' },
        { id:'namnbrickor-skyltar', name:'Namnskyltar', description:'Personlig skylt', parentId:'skyltar' },
        { id:'ovriga-skyltar', name:'Övriga skyltar', description:'Övriga skyltar', parentId:'skyltar' },
        { id:'dynamisk', name:'Ny <kategori>', description:'Ny & tom' },
      ];
      export default { fetch(request) {
        return storefrontSeo(request, { fetch: async () => new Response(
          '<html><head><title>Formlabb</title><meta name="description" content="Shop"></head><body><div id="root"></div></body></html>',
          { headers: { 'Content-Type': 'text/html' } }),
        }, async catalogRequest => {
          if (request.headers.get('x-catalog-down')) return new Response(null, { status: 503 });
          const path = new URL(catalogRequest.url).pathname;
          if (path === '/api/config') return Response.json({categories});
          if (path === '/api/products') {
            const category = new URL(catalogRequest.url).searchParams.get('category');
            return Response.json({ products: category ? products.filter(p=>categoryProductIds(categories, category).has(p.category)) : products });
          }
          const product = products.find(p => path === '/api/products/' + p.slug && p.published !== false);
          return product ? Response.json({ product }) : new Response(null, { status: 404 });
        });
      } };
    `,
  },
  bundle: true, write: false, format: 'esm', platform: 'browser',
});
const worker = new Miniflare({ workers: [{ config: {
  name: 'seo-test', compatibilityDate: '2026-10-12',
  manifest: { mainModule: 'index.js', modules: { 'index.js': { type: 'esm', contents: outputFiles[0].text } } },
} }] });
after(() => worker.dispose());
const get = (path, options) => worker.dispatchFetch('https://formlabb.se' + path, options);
const schema = async path => {
  const html = await (await get(path)).text();
  return JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
};

test('main pages have one canonical URL independent of tracking and trailing slash', async () => {
  for (const path of ['/', '/produkter', '/om-oss', '/kontakt', '/egen-print', '/designa-skylt']) {
    const html = await (await get((path === '/' ? path : path + '/') + '?utm_source=google')).text();
    assert.ok(html.includes('<link rel="canonical" href="https://formlabb.se' + path + '">'));
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  }
});

test('legacy product URL redirects before returning duplicate HTML', async () => {
  const response = await get('/produkter/spiral-vas/?utm_source=google', { redirect: 'manual' });
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://formlabb.se/produkter/vas-nexo?utm_source=google');
});

test('Christmas category redirects to its canonical landing page', async () => {
  const response = await get('/produkter/?kategori=julkollektionen', { redirect: 'manual' });
  assert.equal(response.status, 301);
  assert.equal(new URL(response.headers.get('location')).pathname, '/julkollektionen');
});

test('offers match checkout shipping, including discounts crossing the free-shipping threshold', async () => {
  for (const [slug, price, shipping] of [['vas', 200, 59], ['stor', 699, 0], ['rea', 400, 59]]) {
    const data = await schema('/produkter/' + slug);
    assert.equal(data.offers.price, price);
    assert.equal(data.offers.shippingDetails.shippingRate.value, shipping);
    assert.equal(data.offers.shippingDetails.shippingDestination.addressCountry, 'SE');
    assert.equal(data.offers.hasMerchantReturnPolicy.merchantReturnDays, 30);
    assert.equal(data.offers.hasMerchantReturnPolicy.returnFees, 'https://schema.org/FreeReturn');
    assert.equal(data.aggregateRating, undefined);
    assert.equal(data.review, undefined);
  }
});

test('personalized and unavailable products do not get unverified return promises', async () => {
  for (const slug of ['namnornament', 'julkula-med-namn', 'slut']) {
    assert.equal((await schema('/produkter/' + slug)).offers.hasMerchantReturnPolicy, undefined);
  }
});

test('product canonical and JSON remain safe with markup characters', async () => {
  const response = await get('/produkter/vas/?utm_source=google');
  const html = await response.text();
  assert.ok(html.includes('href="https://formlabb.se/produkter/vas"'));
  assert.ok(html.includes('Vas &lt;Signe&gt; &amp; skål'));
  assert.equal((await schema('/produkter/vas')).name, 'Vas <Signe> & skål');
});

test('feed uses canonical links, escaped XML, matching prices and public images', async () => {
  const response = await get('/merchant-feed.xml');
  assert.match(response.headers.get('content-type'), /application\/xml/);
  const xml = await response.text();
  assert.ok(xml.includes('Vas &lt;Signe&gt; &amp; skål'));
  assert.ok(xml.includes('<g:link>https://formlabb.se/produkter/vas</g:link>'));
  assert.ok(xml.includes('<g:image_link>https://formlabb.se/images/vas.webp</g:image_link>'));
  assert.ok(xml.includes('<g:price>400.00 SEK</g:price>'));
  assert.ok(xml.includes('<g:availability>out_of_stock</g:availability>'));
  assert.ok(!xml.includes('<g:id>hidden</g:id>'));
  assert.ok(!xml.includes('<g:id>no-image</g:id>'));
});

test('quote-only products remain discoverable without a price offer or merchant listing', async () => {
  const product = await schema('/produkter/specialprodukt');
  assert.equal(product['@type'], 'Product');
  assert.equal(product.offers, undefined);
  const feed = await (await get('/merchant-feed.xml')).text();
  assert.ok(!feed.includes('<g:id>quote-only</g:id>'));
  assert.ok(!feed.includes('<g:id>nyar-quote</g:id>'));
  assert.ok(!feed.includes('<g:id>nyar-buy</g:id>'));
  assert.equal((await schema('/produkter/nyar-midnight-flaskstall')).offers, undefined);
  assert.equal((await schema('/produkter/nyar-glasunderlagg')).offers, undefined);
  const sitemap = await (await get('/sitemap.xml')).text();
  assert.ok(sitemap.includes('https://formlabb.se/produkter/specialprodukt'));
});

test('unknown products are 404 and unavailable catalog feeds return 503', async () => {
  assert.equal((await get('/produkter/saknas')).status, 404);
  for (const path of ['/merchant-feed.xml', '/sitemap.xml']) {
    assert.equal((await get(path, { headers: { 'x-catalog-down': '1' } })).status, 503);
  }
});

test('legacy category links preserve filters and canonical Christmas route', async () => {
  for (const [oldPath, expected] of [
    ['/produkter?kategori=nyar&sok=servett&utm_source=google', '/kategori/nyar?sok=servett&utm_source=google'],
    ['/produkter?origin=header&kategori=inredning', '/kategori/inredning?origin=header'],
    ['/produkter?kategori=alla&sok=vas', '/produkter?sok=vas'],
    ['/kategori/julkollektionen?sok=gran', '/julkollektionen?sok=gran'],
  ]) {
    const response = await get(oldPath, { redirect: 'manual' });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://formlabb.se' + expected);
  }
  assert.equal((await get('/fyndhornan?kategori=inredning')).status, 200);
});

test('category pages have unique metadata, exact approved hero references and crawlable content', async () => {
  const home = await (await get('/kategori/inredning/?utm_source=google')).text();
  const nyar = await (await get('/kategori/nyar')).text();
  const jul = await (await get('/julkollektionen')).text();
  for (const [html, path, asset] of [[home,'/kategori/inredning','inredning'],[nyar,'/kategori/nyar','nyar'],[jul,'/julkollektionen','julkollektionen']]) {
    assert.ok(html.includes('<link rel="canonical" href="https://formlabb.se' + path + '">'));
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
    assert.ok(html.includes('<meta property="og:image" content="https://formlabb.se/images/categories/' + asset + '.webp">'));
    assert.ok(!html.includes('noindex'));
  }
  const titles = [home, nyar, jul].map(html => html.match(/<title>(.*?)<\/title>/)[1]);
  assert.equal(new Set(titles).size, 3);
  assert.ok(home.includes('<h1>Hem &amp; inredning</h1>'));
  assert.ok(home.includes('href="/produkter/vas">Vas &lt;Signe&gt; &amp; skål</a>'));
  assert.ok(!home.includes('href="/produkter/nyar-midnight-flaskstall"'));
  assert.ok(nyar.includes('href="/produkter/nyar-midnight-flaskstall"'));
  assert.ok(jul.includes('href="/produkter/julkula-med-namn"'));
});

test('empty categories remain usable but noindex; unknown routes return 404', async () => {
  for (const id of ['dynamisk']) {
    const response = await get('/kategori/' + id);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
    const html = await response.text();
    assert.ok(html.includes('<meta name="robots" content="noindex, follow">'));
    assert.ok(html.includes('Det finns inga produkter i den här kategorin just nu.'));
    assert.ok(!html.includes('/produkter/dold'));
  }
  const response = await get('/kategori/saknas');
  assert.equal(response.status, 404);
  assert.match(response.headers.get('x-robots-tag'), /noindex/);
  assert.equal((await get('/kategori/saknas', { method: 'HEAD' })).status, 404);
  assert.equal((await get('/kategori/inredning', { headers: { 'x-catalog-down': '1' } })).status, 503);
});

test('sitemap lists canonical nonempty categories and excludes empty categories', async () => {
  const sitemap = await (await get('/sitemap.xml')).text();
  for (const path of ['/kategori/inredning', '/kategori/nyar', '/julkollektionen', '/kategori/specialbestallningar', '/kategori/klickers', '/kategori/namnbrickor-skyltar']) {
    assert.ok(sitemap.includes('<loc>https://formlabb.se' + path + '</loc>'));
  }
  for (const path of ['dynamisk', 'julkollektionen']) {
    assert.ok(!sitemap.includes('<loc>https://formlabb.se/kategori/' + path + '</loc>'));
  }
});

test('Helix made-to-order is in the sitemap but omits an unverified structured offer and merchant feed item', async () => {
  assert.equal((await schema('/produkter/helix-fruktskal')).offers, undefined);
  const feed = await (await get('/merchant-feed.xml')).text();
  assert.ok(!feed.includes('<g:id>helix-buy</g:id>'));
  const sitemap = await (await get('/sitemap.xml')).text();
  assert.ok(sitemap.includes('https://formlabb.se/produkter/helix-fruktskal'));
});

test('populated Klickers category is indexed with both products but pending and made-to-order concepts omit merchant prices', async () => {
  const response = await get('/kategori/klickers');
  assert.equal(response.status, 200);
  assert.ok(!response.headers.get('x-robots-tag')?.includes('noindex'));
  const html = await response.text();
  assert.ok(html.includes('href="/produkter/klicker-cyber-reactor"'));
  assert.ok(html.includes('href="/produkter/klicker-drakogat"'));
  assert.ok(!html.includes('/produkter/dold'));
  for (const slug of ['klicker-cyber-reactor', 'klicker-drakogat']) assert.equal((await schema('/produkter/' + slug)).offers, undefined);
  const feed = await (await get('/merchant-feed.xml')).text();
  assert.ok(!feed.includes('<g:id>clicker-quote</g:id>'));
  assert.ok(!feed.includes('<g:id>clicker-buy</g:id>'));
});

test('populated personalized signs category is indexable without a price offer or merchant listing', async () => {
  const response = await get('/kategori/namnbrickor-skyltar');
  assert.equal(response.status, 200);
  assert.ok(!response.headers.get('x-robots-tag')?.includes('noindex'));
  assert.ok((await response.text()).includes('href="/produkter/namnskylt-art-deco"'));
  assert.equal((await schema('/produkter/namnskylt-art-deco')).offers, undefined);
  const feed = await (await get('/merchant-feed.xml')).text();
  assert.ok(!feed.includes('<g:id>sign-quote</g:id>'));
});


test('Skyltar aggregates both sign groups, links to children and designer, and keeps stable canonical URLs', async () => {
  const parent = await get('/kategori/skyltar');
  assert.equal(parent.status, 200);
  assert.ok(!parent.headers.get('x-robots-tag')?.includes('noindex'));
  const html = await parent.text();
  for (const link of ['/kategori/namnbrickor-skyltar','/kategori/ovriga-skyltar','/designa-skylt','/produkter/namnskylt-art-deco','/produkter/skylt-husnummer']) assert.ok(html.includes('href="' + link + '"'));
  assert.ok(html.includes('https://formlabb.se/kategori/skyltar'));
  assert.ok(html.includes('https://formlabb.se/images/categories/skyltar-v2.webp'));
  assert.ok((await (await get('/kategori/klickers')).text()).includes('https://formlabb.se/images/categories/klickers-v2.webp'));
  const child = await get('/kategori/namnbrickor-skyltar');
  const childHtml = await child.text();
  assert.ok(childHtml.includes('<h1>Namnskyltar</h1>'));
  assert.ok(childHtml.includes('href="/kategori/skyltar"'));
  const other = await get('/kategori/ovriga-skyltar');
  assert.equal(other.status, 200);
  assert.ok(!other.headers.get('x-robots-tag')?.includes('noindex'));
  const otherHtml = await other.text();
  assert.ok(otherHtml.includes('href="/produkter/skylt-husnummer"'));
  assert.ok(!otherHtml.includes('href="/produkter/namnskylt-art-deco"'));
  assert.equal((await schema('/produkter/skylt-husnummer')).offers, undefined);
  assert.ok(!(await (await get('/merchant-feed.xml')).text()).includes('<g:id>other-sign-quote</g:id>'));
  const sitemap = await (await get('/sitemap.xml')).text();
  assert.ok(sitemap.includes('https://formlabb.se/kategori/skyltar'));
  assert.ok(sitemap.includes('https://formlabb.se/kategori/namnbrickor-skyltar'));
  assert.ok(sitemap.includes('https://formlabb.se/kategori/ovriga-skyltar'));
  assert.ok(sitemap.includes('https://formlabb.se/produkter/skylt-husnummer'));
});


test('the sign designer has unique metadata and its canonical URL in the sitemap', async () => {
  const html = await (await get('/designa-skylt')).text();
  assert.ok(html.includes('<title>Designa din egen skylt | Formlabb</title>'));
  const sitemap = await (await get('/sitemap.xml')).text();
  assert.ok(sitemap.includes('<loc>https://formlabb.se/designa-skylt</loc>'));
});
