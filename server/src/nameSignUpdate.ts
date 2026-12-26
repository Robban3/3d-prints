import { parseProductInput } from './catalogValidation.ts';
import { nameSignSlugs } from './productAvailability.ts';
import type { Category, Material, Product } from './types.ts';

export const nameSignUpdateId = 'shop-namnskyltar-exklusiv-v2-2026-12-26';

// The owner's ten approved V2 design concept cells, in board order. The names
// visible on the photos are examples, never fixed product personalization.
const concepts = [
  { slug: nameSignSlugs[0], name: 'Silverlook – värdbricka', tagline: 'Klassisk, avskalad namnbrickelook med silverfärgad yta.', details: 'Planerad 3D-printad namnbricka med borstad metall-look i silverton och mörk text, inte en bricka av äkta silver. På baksidan planeras ett långt vikt clips i fjäderstål, separat från den printade brickan. Exakt infästning, klämkraft och slutligt material fastställs och provas innan produktion.', colors: 'Silverfärgad / svart', imageId:'5317a8d792bc93c51a265d6c1d14dc40' },
  { slug: nameSignSlugs[1], name: 'Art Deco – namnskylt', tagline: 'Guldfärgad solfjäder och trappad kontur mot svart.', details: 'En stående namnskylt med svart fond, guldfärgade kantlinjer och solfjädersmotiv inspirerat av art déco.', colors: 'Svart / guldton', imageId:'35223cdee42bb6d44cd37626eec52271' },
  { slug: nameSignSlugs[2], name: 'Arkitektonisk – namnskylt', tagline: 'Skulpturala, sneda ramar i mörk metallton.', details: 'En asymmetrisk, stående namnskylt med fasetterade ramar, mörk fond och kopparfärgad text.', colors: 'Mörkgrå / svart / kopparton', imageId:'84c81fb161828862bf3ef1c030d38435' },
  { slug: nameSignSlugs[3], name: 'Organisk – namnskylt', tagline: 'Mjuk vågform i benvitt och olivgrönt.', details: 'En asymmetrisk namnskylt med mjuka, organiska linjer, ljus fond och en olivgrön våg längs foten.', colors: 'Benvit / olivgrön', imageId:'606adbb32ac822806dc8b79c09a95b22' },
  { slug: nameSignSlugs[4], name: 'Fjäll – namnskylt', tagline: 'Stiliserade bergstoppar i midnattsblått och silverton.', details: 'En liggande namnskylt i facetterade bergsformer med ljusa toppar och ljus text mot mörkblå fond.', colors: 'Mörkblå / silverton / benvit', imageId:'d9f8e8fa4103fe3014048ac40ef4e76e' },
  { slug: nameSignSlugs[5], name: 'Drake – namnskylt', tagline: 'Detaljerad drake i vinrött med guldfärgade detaljer.', details: 'En skulpterad drake med vinröda fjäll slingrar sig runt den guldfärgade, liggande namnskylten på mörkröd fot.', colors: 'Vinröd / guldton / brun', imageId:'3371754aab75b5e94c08e588040d5cd2' },
  { slug: nameSignSlugs[6], name: 'Futuristisk – namnskylt', tagline: 'Dynamiska, sneda linjer i silverton, svart och lila.', details: 'En kantig, futuristisk namnskylt med silverfärgade ramar, mörk fond, lila sidodetaljer och ljus text.', colors: 'Silverton / svart / lila', imageId:'a136c7efda8ca7d7aaeaa388820112e8' },
  { slug: nameSignSlugs[7], name: 'Sidenband – namnskylt', tagline: 'Slingrande band och solfjäderblad i rosé och champagneguld.', details: 'En mjukt slingrande namnskylt med guldfärgade band, roséfärgad fond, ljus text och diskreta bladmotiv.', colors: 'Rosé / champagneguld / benvit', imageId:'3c0cce2c4a1f6aa1d1a4c8669df1b8d3' },
  { slug: nameSignSlugs[8], name: 'Kugghjul – namnskylt', tagline: 'Retroindustriell design med metalltoner och trälook.', details: 'En liggande namnskylt med dekorativa guldfärgade kugghjul, brun trälook och borstad metall-look i namnfältet.', colors: 'Brun / mässingston / svart', imageId:'8e2fa21f40ff5f5d3d660cdccf66446b' },
  { slug: nameSignSlugs[9], name: 'Japansk – namnskylt', tagline: 'Bonsai, rund sol och mjuka vågor i japanskinspirerad stil.', details: 'En bågformad namnskylt med mörkgrön fond, kopparfärgad ram, stiliserad bonsai, ljus sol och vågformer.', colors: 'Mörkgrön / kopparton / benvit / brun', imageId:'a322fe65f20732f432fd8653ead70bc2' },
] as const;

const normalized = (name: string) => name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const designName = (name: string) => normalized(name).replace(/namnskylt|namnbricka/g, '');


interface NameSignCatalog {
  categories: Category[];
  materials: Material[];
  products: Product[];
  appliedUpdates?: string[];
}

/** One-time additive catalog migration; seller's existing records and deletions win. */
export function updateNameSigns<T extends NameSignCatalog>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(nameSignUpdateId)) return catalog;
  if (!catalog.categories.some(entry => entry.id === 'namnbrickor-skyltar') || !catalog.materials.some(entry => entry.id === 'pla')) return catalog;

  const additions: Product[] = [];
  for (const concept of concepts) {
    const existing = catalog.products.some(product => product.slug === concept.slug || (
      product.category === 'namnbrickor-skyltar' && (
        designName(product.name) === designName(concept.name) ||
        (concept.slug === nameSignSlugs[0] && ['vardbricka', 'vardbrickamedclips', 'silvervardbricka', 'vardbrickasilver', 'silverlook'].includes(designName(product.name)))
      )
    ));
    if (existing) continue;
    const id = 'p-' + concept.slug;
    if (catalog.products.some(product => product.id === id)) return catalog;
    const input = parseProductInput({
      slug: concept.slug,
      name: concept.name,
      tagline: concept.tagline,
      description: concept.details + ' Personlig text väljer du själv; namnet på produktbilden är enbart ett exempel. Skriv önskat namn eller annan text i beskrivningen när du begär offert, tillsammans med önskade mått. Produktbilden är en designvisualisering för 3D-print, inte ett foto av en färdig produkt. Slutliga material, form, färger, mått, pris och leveranstid bekräftas i offerten innan produktion.',
      category: 'namnbrickor-skyltar',
      price: 0,
      stock: 0,
      // Required catalog material identifier only; final material is pending.
      material: 'pla',
      finish: 'Fastställs före produktion',
      printTimeHours: 0,
      dimensions: { width: 0, depth: 0, height: 0 },
      weightGrams: 0,
      specificationsPending: true,
      colors: [concept.colors],
      highlights: [
        concept.tagline,
        'Namn och text anpassas efter ditt önskemål',
        'Designvisualisering – slutligt utförande bekräftas före produktion',
      ],
      published: true,
      featured: false,
      rating: 0,
      reviewCount: 0,
      art: { shape: 'organizer', tone: 'grafit' },
      image: { id: concept.imageId, fileName: concept.slug + '-visualisering.webp' },
    }, {
      categoryIds: catalog.categories.map(entry => entry.id),
      materialIds: catalog.materials.map(entry => entry.id),
    });
    const image = input.image;
    if (!image) throw new Error('Namnskyltens produktbild saknas.');
    const { saleReferencePrice: _unused, ...fields } = input;
    additions.push({
      ...fields, id, articleKey: 'migration:' + concept.slug,
      image: { ...image, url: `/images/catalog-seed/${image.id}.webp` },
    });
  }
  return { ...catalog, products: [...catalog.products, ...additions], appliedUpdates: [...(catalog.appliedUpdates ?? []), nameSignUpdateId] };
}
