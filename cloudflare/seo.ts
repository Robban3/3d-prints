import type { Category, Product } from '../client/src/types';
import { selectedProductImage } from '../client/src/lib/productImage';
import { productPrice } from '../client/src/lib/productPrice';
import { isQuoteOnlyProduct, isMadeToOrderProduct } from '../server/src/productAvailability';
import { shippingFor } from '../server/src/shipping';
import { christmasCategory, christmasPath } from '../client/src/lib/christmas';
import { categoryLanding, categoryPath } from '../client/src/lib/categoryLanding';
import { categoryProductIds } from '../server/src/signCategoryUpdate';
import { signCategoryIds } from '../client/src/lib/categoryHierarchy';

const origin = 'https://formlabb.se';
const productPath = (slug: string) => '/produkter/' + encodeURIComponent(slug);
const absolute = (path: string) => new URL(path, origin).href;
const escapeMarkup = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

type FetchCatalog = (request: Request) => Promise<Response>;

const pages: Record<string, [string, string]> = {
  '/': ['Formlabb – 3D-printade produkter och egna printjobb', 'Formlabb printar egendesignade 3D-produkter för hem och kontor – och tar emot dina egna filer för print på beställning.'],
  '/produkter': ['Produkter | Formlabb', 'Upptäck Formlabbs 3D-printade produkter för hem och kontor.'],
  '/fyndhornan': ['Fyndhörnan | Formlabb', 'Upptäck aktuella erbjudanden hos Formlabb.'],
  '/egen-print': ['3D-print på beställning i Göteborg | Formlabb', 'Få prisförslag på 3D-printade reservdelar, prototyper och små serier. Beskriv vad du behöver eller bifoga en 3D-fil.'],
  '/designa-skylt': ['Designa din egen skylt | Formlabb', 'Skapa en personlig skylt med egen text, form, färger, mått och logotyp. Förhandsvisa din design och begär offert på 3D-print i Göteborg.'],
  '/litofan': ['Litofan | Formlabb', 'Skapa en personlig litofan från ditt foto.'],
  '/angra-kop': ['Ångra köp | Formlabb', 'Meddela Formlabb att du vill ångra ett köp och få ett mottagningsbevis.'],
  '/om-oss': ['Om oss | Formlabb', 'Läs om Formlabb, frakt, returer och vanliga frågor.'],
  '/material': ['Material | Formlabb', 'Läs om materialen för våra 3D-printade produkter.'],
  '/sa-funkar-det': ['Så funkar det | Formlabb', 'Så beställer du produkter och egna printjobb hos Formlabb.'],
  '/kontakt': ['Kontakt | Formlabb', 'Kontakta Formlabb för hjälp med produkter och printjobb.'],
  '/integritet': ['Integritet | Formlabb', 'Så hanterar Formlabb dina personuppgifter.'],
};

export function productOffer(product: Product) {
  const price = productPrice(product, product.sizes?.[0]?.priceDelta ?? 0).price;
  return {
    '@type': 'Offer',
    url: absolute(productPath(product.slug)),
    priceCurrency: 'SEK',
    price,
    availability: 'https://schema.org/' + (product.stock > 0 ? 'InStock' : 'OutOfStock'),
    shippingDetails: {
      '@type': 'OfferShippingDetails',
      shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'SE' },
      shippingRate: { '@type': 'MonetaryAmount', value: shippingFor(price), currency: 'SEK' },
    },
    // The published policy promises 30-day free returns for stock products.
    // Do not infer the terms for made-to-order or personalized products.
    ...(product.stock > 0 && !['namnornament', 'var-forsta-jul', 'julkula-med-namn'].includes(product.slug) ? {
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        merchantReturnLink: absolute('/om-oss'),
        applicableCountry: 'SE',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 30,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn',
      },
    } : {}),
  };
}

export function merchantFeed(products: Product[]) {
  const items = products.filter(product => product.published !== false && !isQuoteOnlyProduct(product) && !isMadeToOrderProduct(product)).flatMap(product => {
    const image = selectedProductImage(product)?.url;
    if (!image) return [];
    const offer = productOffer(product);
    const fields = {
      id: product.id, title: product.name, description: product.description || product.tagline,
      link: offer.url, image_link: absolute(image), condition: 'new',
      availability: product.stock > 0 ? 'in_stock' : 'out_of_stock',
      price: offer.price.toFixed(2) + ' SEK', brand: 'Formlabb',
      // Formlabb designs and manufactures these products; do not invent GTINs.
      identifier_exists: 'no',
    };
    return ['<item>' + Object.entries(fields).map(([key, value]) =>
      '<g:' + key + '>' + escapeMarkup(value) + '</g:' + key + '>').join('') +
      '<g:shipping><g:country>SE</g:country><g:price>' +
      offer.shippingDetails.shippingRate.value.toFixed(2) + ' SEK</g:price></g:shipping></item>'];
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>' +
    '<title>Formlabb</title><link>' + origin + '</link><description>Formlabbs produkter</description>' +
    items.join('') + '</channel></rss>';
}

export async function storefrontSeo(
  request: Request, assets: Fetcher, fetchCatalog: FetchCatalog,
): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  if (pathname === '/robots.txt') {
    return new Response('User-agent: *\nDisallow: /verkstad\nSitemap: ' +
      absolute('/sitemap.xml') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (pathname === '/sitemap.xml' || pathname === '/merchant-feed.xml') {
    const catalog = await fetchCatalog(new Request(new URL('/api/products', url)));
    if (!catalog.ok) return new Response(null, { status: 503 });
    const { products } = await catalog.json<{ products: Product[] }>();
    if (pathname === '/merchant-feed.xml') {
      return new Response(merchantFeed(products), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
    }
    const config = await fetchCatalog(new Request(new URL('/api/config', url)));
    if (!config.ok) return new Response(null, { status: 503 });
    const { categories } = await config.json<{ categories: Category[] }>();
    const published = products.filter(product => product.published !== false);
    const populated = new Set(published.map(product => product.category));
    const paths = [...Object.keys(pages),
      ...categories.filter(category => category.id !== 'alla' && [...categoryProductIds(categories, category.id)].some(id => populated.has(id))).map(category => categoryPath(category.id)),
      ...published.map(product => productPath(product.slug))];
    return new Response('<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      [...new Set(paths)].map(path => '<url><loc>' + escapeMarkup(absolute(path)) + '</loc></url>').join('') +
      '</urlset>', { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  }

  if (pathname.replace(/\/$/, '') === '/produkter' && url.searchParams.has('kategori')) {
    const category = url.searchParams.get('kategori') || 'alla';
    if (!/^[a-z0-9-]+$/.test(category)) return new Response('Kategorin hittades inte', { status: 404, headers: { 'X-Robots-Tag': 'noindex, follow' } });
    url.pathname = categoryPath(category);
    url.searchParams.delete('kategori');
    return Response.redirect(url.href, 301);
  }

  const categoryMatch = /^\/kategori\/([a-z0-9-]+)\/?$/i.exec(pathname);
  if (categoryMatch && (categoryMatch[1] === christmasCategory || categoryMatch[1] === 'alla')) {
    url.pathname = categoryPath(categoryMatch[1]!);
    url.searchParams.delete('kategori');
    return Response.redirect(url.href, 301);
  }

  if (pathname.replace(/\/$/, '') === '/produkter/spiral-vas') {
    url.pathname = '/produkter/vas-nexo';
    return Response.redirect(url.href, 301);
  }

  const html = await assets.fetch(request);
  if (!html.ok || !html.headers.get('Content-Type')?.includes('text/html')) return html;
  const isCategory = pathname === christmasPath || pathname === christmasPath + '/' || pathname.toLowerCase().startsWith('/kategori/');
  if (isCategory) {
    // Resolve against the live category configuration, not against a hardcoded
    // marketing list: an admin may add, rename or remove categories.
    const categoryId = pathname === christmasPath || pathname === christmasPath + '/' ? christmasCategory : categoryMatch?.[1];
    if (!categoryId) return notFound(html);
    const config = await fetchCatalog(new Request(new URL('/api/config', url)));
    if (!config.ok) return temporarilyUnavailable(html);
    const { categories } = await config.json<{ categories: Category[] }>();
    const category = categories.find(entry => entry.id === categoryId);
    if (!category) return notFound(html);
    const productUrl = new URL('/api/products', url);
    productUrl.searchParams.set('category', categoryId);
    const catalog = await fetchCatalog(new Request(productUrl));
    if (!catalog.ok) return temporarilyUnavailable(html);
    const { products } = await catalog.json<{ products: Product[] }>();
    const ids = categoryProductIds(categories, categoryId);
    const published = products.filter(product => product.published !== false && ids.has(product.category));
    const landing = categoryLanding(category);
    const path = categoryPath(categoryId);
    const robots = published.length ? undefined : 'noindex, follow';
    if (request.method === 'HEAD') return withRobots(new Response(null, { headers: html.headers }), robots);
    // Useful, crawlable category content in the raw HTML. React replaces it
    // with the same category heading/intro, hero, filters and product cards.
    const list = published.length ? '<h2>Produkter</h2><ul>' + published.map(product =>
      '<li><a href="' + escapeMarkup(productPath(product.slug)) + '">' + escapeMarkup(product.name) + '</a></li>').join('') + '</ul>'
      : '<p>Det finns inga produkter i den här kategorin just nu.</p><a href="/egen-print?offert=1">Få prisförslag</a>';
    const parent = categories.find(entry => entry.id === category.parentId);
    const children = categories.filter(entry => entry.parentId === (parent?.id ?? category.id));
    const breadcrumb = '<nav aria-label="Brödsmulor"><a href="/">Start</a> / <a href="/produkter">Produkter</a>' +
      (parent ? ' / <a href="' + escapeMarkup(categoryPath(parent.id)) + '">' + escapeMarkup(parent.name) + '</a>' : '') + '</nav>';
    const familyLinks = children.length ? '<nav aria-label="Underkategorier"><ul>' + children.map(entry =>
      '<li><a href="' + escapeMarkup(categoryPath(entry.id)) + '">' + escapeMarkup(entry.name) + '</a></li>').join('') + '</ul></nav>' : '';
    const designer = signCategoryIds.has(categoryId) ? '<a href="/designa-skylt">Designa din egen skylt</a>' : '';
    const categoryLinks = '<nav aria-label="Handla efter kategori"><ul>' + categories
      .filter(entry => entry.id !== 'alla' && entry.id !== categoryId)
      .map(entry => '<li><a href="' + escapeMarkup(categoryPath(entry.id)) + '">' + escapeMarkup(entry.name) + '</a></li>').join('') + '</ul></nav>';
    return withRobots(decorate(landing.title, landing.description, path, landing.image, undefined, robots)
      .on('#root', { element(element) {
        element.setInnerContent(breadcrumb + '<h1>' + escapeMarkup(category.name) + '</h1><p>' + escapeMarkup(landing.intro) + '</p>' + designer + familyLinks + list + categoryLinks, { html: true });
      } }).transform(html), robots);
  }

  if (request.method === 'HEAD') return html;
  const match = /^\/produkter\/([a-z0-9-]+)\/?$/i.exec(pathname);
  if (!match) {
    const path = pathname.replace(/\/$/, '') || '/';
    const page = pages[path];
    return page ? decorate(page[0], page[1], path).transform(html) : html;
  }
  const catalog = await fetchCatalog(new Request(new URL('/api/products/' + match[1], url)));
  if (catalog.status === 404) return new Response(html.body, { status: 404, headers: html.headers });
  if (!catalog.ok) return html;
  const { product } = await catalog.json<{ product: Product }>();
  const path = productPath(product.slug);
  const image = selectedProductImage(product)?.url;
  const description = product.description || product.tagline;
  const markup = image && {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    image: absolute(image),
    description,
    sku: product.articleNumber,
    brand: { '@type': 'Brand', name: 'Formlabb' },
    ...((isQuoteOnlyProduct(product) || isMadeToOrderProduct(product)) ? {} : { offers: productOffer(product) }),
  };
  return decorate(product.name + ' | Formlabb', description, path, image, markup || undefined).transform(html);
}

function withRobots(response: Response, robots?: string) {
  if (!robots) return response;
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', robots);
  return new Response(response.body, { status: response.status, headers });
}

function notFound(html: Response) {
  return withRobots(new Response(html.body, { status: 404, headers: html.headers }), 'noindex, follow');
}

function temporarilyUnavailable(html: Response) {
  const headers = new Headers(html.headers);
  headers.set('Retry-After', '60');
  return new Response(html.body, { status: 503, headers });
}

function decorate(
  title: string, description: string, path: string, image?: string, schema?: object, robots?: string,
) {
  const canonical = escapeMarkup(absolute(path));
  return new HTMLRewriter()
    .on('title', { element(element) { element.setInnerContent(title); } })
    .on('meta[name="description"]', { element(element) { element.setAttribute('content', description); } })
    .on('head', { element(element) {
      element.append(
        '<link rel="canonical" href="' + canonical + '">' +
        '<meta property="og:url" content="' + canonical + '">' +
        '<meta property="og:title" content="' + escapeMarkup(title) + '">' +
        '<meta property="og:description" content="' + escapeMarkup(description) + '">' +
        (robots ? '<meta name="robots" content="' + escapeMarkup(robots) + '">' : '') +
        (image ? '<meta property="og:image" content="' + escapeMarkup(absolute(image)) + '">' : '') +
        (schema ? '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>' : ''),
        { html: true },
      );
    } });
}
