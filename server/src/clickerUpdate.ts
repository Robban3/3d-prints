import { parseProductInput } from './catalogValidation.ts';
import { clickerSlugs } from './productAvailability.ts';
import type { Category, Material, Product } from './types.ts';

export const clickerUpdateId = 'shop-klickers-2026-12-26';

// Explicitly selected concepts, in order of the owner's approved image boards.
const concepts = [
  { slug: clickerSlugs[0], name: 'Cyber Reactor', tagline: 'Neongrönt reaktorreglage i en mörk, futuristisk kapsel.', details: 'En facetterad svart kapsel, silverfärgad ram och neongrön knapp med reaktorsymbol.', colors: 'Svart / neongrön / silver', imageId:'5e2488bd5b2b2aa61801787b835d7c22' },
  { slug: clickerSlugs[1], name: 'Drakögat', tagline: 'Ett gyllene draköga omgivet av lila fjäll.', details: 'Det guldfärgade ögat har en smal mörk pupill och ramas in av överlappande mörklila drakfjäll.', colors: 'Mörklila / guld / svart', imageId:'6c648d3a418bbfdbce628da5fad0b58b' },
  { slug: clickerSlugs[2], name: 'Turbo Piston', tagline: 'Motorsportinspirerad kolv i rött och metalltoner.', details: 'En röd kolvknapp i ett maskinliknande hölje med silverfärgade kylflänsar och svart bas.', colors: 'Röd / silver / svart', imageId:'713e404d786dc6584aac54adc28452a3' },
  { slug: clickerSlugs[3], name: 'Samurajen', tagline: 'Detaljerad samurajmask i svart, guld och rött.', details: 'En skulpterad hjälm och mask med guldornament, röda snoddar och mörk rustning.', colors: 'Svart / guld / röd', imageId:'64aa19424983f896362678e9d318b910' },
  { slug: clickerSlugs[4], name: 'Pixel Ghost', tagline: 'Pixelinspirerat spöke med blå knapp och svart blick.', details: 'En vit, kantig spökfigur med svarta pixelögon och klarblå korsformad knapp.', colors: 'Vit / blå / svart', imageId:'4585df851607d3ade74a82b20f18b173' },
  { slug: clickerSlugs[5], name: 'Kraken', tagline: 'Havsdjupets tentakler kring en guldfärgad knapp.', details: 'En mörkt turkos kraken med ljusa sugkoppar och central guldfärgad knapp mot mörk botten.', colors: 'Turkos / guld / benvit / mörkblå', imageId:'b8fcdcc3222ec0b1465ede9f450f34e3' },
  { slug: clickerSlugs[6], name: 'Mini Arcade', tagline: 'Retrodoftande arkadmaskin i litet format.', details: 'En lila arkadform med röd tryckknapp, benvita detaljer och mörk kontrollpanel.', colors: 'Lila / röd / benvit / svart', imageId:'3822c1369142ac19c3be52c7e971f82f' },
  { slug: clickerSlugs[7], name: 'Meteor Core', tagline: 'Glödande orange kärna i en svart, facetterad sten.', details: 'En orange geometrisk knapp omges av mörka stenfasetter och röda spricklinjer.', colors: 'Svart / orange / röd', imageId:'4b703392c389655cacdd9cf695a386b9' },
  { slug: clickerSlugs[8], name: 'Astro Pod', tagline: 'Rymdhjälm med mörkt visir och ljus kupol.', details: 'En silverfärgad astronauthjälm med svart visir, blå infattningar och benvit knapp.', colors: 'Silver / svart / blå / benvit', imageId:'11aabca7fd9b8db8d944caf9d09d1410' },
  { slug: clickerSlugs[9], name: 'Espresso Shot', tagline: 'En mörkgrön miniatyrkopp med gyllene kaffetopp.', details: 'En grön espressokopp med guldfärgade linjer, kaffefärgad knapp och facetterad svart botten.', colors: 'Mörkgrön / guld / kaffebrun / svart', imageId:'922019b9357dfbcaf6b5c90bd56e88e4' },
] as const;

const listingPrice = 0; // No price approved yet; positive approved price enables MTO buying.
const normalized = (name: string) => name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

interface ClickerCatalog {
  categories: Category[];
  materials: Material[];
  products: Product[];
  appliedUpdates?: string[];
}

/** One-time additive catalog migration; seller edits and deletions win. */
export function updateClickers<T extends ClickerCatalog>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(clickerUpdateId)) return catalog;
  if (!catalog.categories.some(entry => entry.id === 'klickers') || !catalog.materials.some(entry => entry.id === 'pla')) return catalog;

  const additions: Product[] = [];
  for (const concept of concepts) {
    // Don't duplicate an existing seller-created entry, even with a different
    // slug. Compare names only within Klickers, where names may be reused.
    const existing = catalog.products.some(product => product.slug === concept.slug || (
      product.category === 'klickers' && [
        normalized(concept.name), normalized(concept.name + ' klicker'), normalized('klicker ' + concept.name),
      ].includes(normalized(product.name))
    ));
    if (existing) continue;
    const id = 'p-' + concept.slug;
    if (catalog.products.some(product => product.id === id)) return catalog; // Fail closed on identity collision.
    const input = parseProductInput({
      slug: concept.slug,
      name: concept.name + ' – klicker',
      tagline: concept.tagline,
      description: concept.details + ' Planerat 3D-printat klickerutförande med taktil klickmekanism och nyckelringsfäste. Mekanism, passform och slutligt material är ännu inte verifierade genom provutskrift. Produktbilden är en designvisualisering, inte foto av en färdig produkt. Slutliga specifikationer och leveranstid bekräftas innan produktion. Innehåller planerade smådelar; förvaras utom räckhåll för små barn.',
      category: 'klickers',
      price: listingPrice,
      stock: 0,
      // Required material identifier for the catalog. Final filament selection
      // is pending and is not asserted in the customer-facing listing.
      material: 'pla',
      finish: 'Fastställs före produktion',
      printTimeHours: 0,
      dimensions: { width: 0, depth: 0, height: 0 },
      weightGrams: 0,
      specificationsPending: true,
      colors: [concept.colors],
      highlights: [
        concept.tagline,
        'Planerad taktil klickmekanism och nyckelringsfäste',
        'Designvisualisering – slutlig funktion fastställs genom provutskrift',
      ],
      published: true,
      featured: false,
      rating: 0,
      reviewCount: 0,
      art: { shape: 'gearFidget', tone: 'grafit' },
      image: { id: concept.imageId, fileName: concept.slug + '-visualisering.webp' },
    }, {
      categoryIds: catalog.categories.map(entry => entry.id),
      materialIds: catalog.materials.map(entry => entry.id),
    });
    const image = input.image;
    if (!image) throw new Error('Klickerns produktbild saknas.');
    const { saleReferencePrice: _unused, ...fields } = input;
    additions.push({
      ...fields, id, articleKey: 'migration:' + concept.slug,
      image: { ...image, url: `/images/catalog-seed/${image.id}.webp` },
    });
  }
  return { ...catalog, products: [...catalog.products, ...additions], appliedUpdates: [...(catalog.appliedUpdates ?? []), clickerUpdateId] };
}

// The owner approved 79 SEK for the seven simpler designs and 99 SEK
// for the three more detailed designs. Preserve all other seller data.
export const clickerPriceUpdateId = 'shop-klickers-priser-2026-12-26';
const complexClickers = new Set<string>(['klicker-drakogat', 'klicker-kraken', 'klicker-samurajen']);
const clickerPriceSlugs = new Set<string>(clickerSlugs);
export function updateClickerPrices<T extends ClickerCatalog>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(clickerPriceUpdateId)) return catalog;
  if (!catalog.products.some(p => p.category === 'klickers' && clickerPriceSlugs.has(p.slug))) return catalog;
  return { ...catalog, products: catalog.products.map(p => p.category === 'klickers' && clickerPriceSlugs.has(p.slug)
    ? { ...p, price: complexClickers.has(p.slug) ? 99 : 79 } : p),
    appliedUpdates: [...(catalog.appliedUpdates ?? []), clickerPriceUpdateId] };
}
