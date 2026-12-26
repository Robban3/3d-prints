import { parseProductInput } from './catalogValidation.ts';
import { otherSignSlugs } from './productAvailability.ts';
import type { Category, Material, Product } from './types.ts';

export const otherSignUpdateId = 'shop-ovriga-skyltar-2026-12-26';

// The ten varied designs from Robert's exact concept boards, in image order.
const concepts = [
  { slug: otherSignSlugs[0], name: 'Klassiskt husnummer – skylt', tagline: 'Reliefskylt med stora husnummer och guldfärgad dekor.', details: 'En svart fasadskylt med profilerad ram, ljusa husnummer, gatunamn och guldfärgad dekor. 24B och Lindgatan är exempel; välj önskat nummer och gatunamn. Ange tänkt placering och väderexponering i offerten så material och montering kan bedömas.', colors: 'Svart / guldton / benvit', imageId:'497c0eecf5916395fcf81c1c585d5242' },
  { slug: otherSignSlugs[1], name: 'Välkommen – dörrskylt', tagline: 'Oval dörrskylt med olivkvist och mjuk guldfärgad kant.', details: 'En oval välkomstskylt med ljus fond, mörkgrön text, olivkvist och metall-look i guldfärgade kantlinjer. Texten kan anpassas. Ange dörrtyp och om skylten ska sitta ute eller inne.', colors: 'Benvit / olivgrön / guldton', imageId:'9c59c49aa0da70a874eee3c4ea211e49' },
  { slug: otherSignSlugs[2], name: 'Reception – företagsskylt', tagline: 'Grafisk väggskylt med reliefstruktur och kopparfärgad ram.', details: 'En mörk företagsinspirerad väggskylt med lodräta reliefspår, trappad kontur och varm metall-look i text och ram. Reception är exempeltext; välj verksamhetens önskade text. Ange väggens typ och placering.', colors: 'Svart / koppar- och guldton', imageId:'bc115d6eb6b7db701097c97f3d0c3159' },
  { slug: otherSignSlugs[3], name: 'Öppet/Stängt – vändbar skylt', tagline: 'Klassiska gröna och mörkblå sidor med guldfärgade kanter.', details: 'Koncept för en vändbar öppet/stängt-skylt med grön öppet-sida, mörkblå stängt-sida och dekorativa guldfärgade ramar. Bilden visar båda avsedda textsidorna och en illustrativ upphängning. Väggarm, rep och monteringsdetaljer ingår inte om de inte uttryckligen avtalas i offerten. Ange planerad placering och önskad upphängning.', colors: 'Mörkgrön / mörkblå / guldton / benvit', imageId:'480365a7834b2d00ba025acdf0cf9fb4' },
  { slug: otherSignSlugs[4], name: 'WC – dörrskylt', tagline: 'Hög, klassiskt profilerad skylt med tydlig WC-symbol.', details: 'En svart dörrskylt med ljusa WC-symboler och text, guldfärgad dekor och klassiskt profilerad ram. Avsedd som dekorativ informationsskylt, inte certifierad tillgänglighets- eller säkerhetsskylt. Ange önskad symbol, text och placering.', colors: 'Svart / benvit / guldton', imageId:'df9b556a499d89dcd9ca9e2bc2eec5c9' },
  { slug: otherSignSlugs[5], name: 'Vägvisare – Entré/Konferens', tagline: 'Två mörka informationsskyltar med pilar och guldfärgad ram.', details: 'Ett koncept med två liggande vägvisarskyltar, tydliga pilar, ljus text och varm metall-look. Entré och Konferens är exempeltexter; välj egna texter och pilarnas riktning. Avsedd som allmän vägvisning, inte säkerhets- eller utrymningsskylt. Fästen och montering behöver bedömas för platsen i offerten.', colors: 'Svart / benvit / guldton', imageId:'3d52a923d50c476a386c4b9dc09fd620' },
  { slug: otherSignSlugs[6], name: 'Reserverat – bordsskylt', tagline: 'Stående art déco-skylt i svart och guldton.', details: 'En fristående bordsskylt med svart fond, solfjädersmotiv, guldfärgade kantlinjer och ljus text. Reserverat kan ersättas med annan önskad bordstext. Ställningens utformning och stabilitet fastställs före produktion.', colors: 'Svart / guldton / benvit', imageId:'0182d43163f6f1aedb44d3ec8e122a9d' },
  { slug: otherSignSlugs[7], name: 'Meny – menyställ', tagline: 'Olivgrönt menyställ med arkitektonisk ram och ljusa detaljer.', details: 'Ett stående menyställ med välvd dekorativ ram, ljusa kantlinjer och plats för ett menyblad. Ange önskat pappersformat och text i offerten. Det illustrerade menybladet och övriga tillbehör ingår inte om de inte uttryckligen avtalas. Passning och slutlig stabilitet fastställs före produktion.', colors: 'Olivgrön / benvit / guldton', imageId:'078f2e9e6105c2ab7f5b93ec7e4815ef' },
  { slug: otherSignSlugs[8], name: 'Verkstad – väggskylt', tagline: 'Retroindustriell oval skylt med kugghjul och verktygsmotiv.', details: 'En röd och svart verkstadsinspirerad väggskylt med silverfärgad metall-look, dekorativt kugghjul och korsade verktyg. Texten kan anpassas efter önskemål. Ange var skylten ska placeras; material och infästning bekräftas i offerten.', colors: 'Röd / svart / silverton / benvit', imageId:'916f08deca2e3a36e67febdd9bb8224a' },
  { slug: otherSignSlugs[9], name: 'Hemma bäst – väggdekor', tagline: 'Mjuk skrivstil med hus, grönska och varm solnedgång.', details: 'En dekorativ väggskylt med ljus text, gröna former, ett husmotiv och en varm kopparfärgad sol. Texten Hemma bäst kan anpassas; ange önskad text och plats.', colors: 'Mörkgrön / benvit / kopparton', imageId:'fb4cb1ec217450b501e1c356940ec379' },
] as const;

const normalized = (name: string) => name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

interface OtherSignCatalog {
  categories: Category[];
  materials: Material[];
  products: Product[];
  appliedUpdates?: string[];
}

/** One-time additive draft migration: no category creation, seller edits and deletions win. */
export function updateOtherSigns<T extends OtherSignCatalog>(catalog: T): T {
  if (catalog.appliedUpdates?.includes(otherSignUpdateId)) return catalog;
  if (!catalog.categories.some(entry => entry.id === 'ovriga-skyltar') || !catalog.materials.some(entry => entry.id === 'pla')) return catalog;

  const additions: Product[] = [];
  for (const concept of concepts) {
    // Match exact canonical slug or exact design name among sign categories,
    // including existing hidden drafts. Do not overwrite any owner record.
    const existing = catalog.products.some(product => product.slug === concept.slug || (
      ['ovriga-skyltar', 'namnbrickor-skyltar', 'skyltar'].includes(product.category) &&
      normalized(product.name) === normalized(concept.name)
    ));
    if (existing) continue;
    const id = 'p-' + concept.slug;
    if (catalog.products.some(product => product.id === id)) return catalog;
    const input = parseProductInput({
      slug: concept.slug,
      name: concept.name,
      tagline: concept.tagline,
      description: concept.details + ' Produktbilden är en designvisualisering för 3D-print, inte ett foto av en färdig produkt. Skriv önskade mått, text, färger, användning och placering i offertförfrågan. Slutligt material, utförande, pris och leveranstid bekräftas i offerten innan produktion. Monteringsdetaljer, omgivning och övriga rekvisita på bilden ingår bara om det uttryckligen avtalas.',
      category: 'ovriga-skyltar',
      price: 0,
      stock: 0,
      // Required catalog field; final material not determined or advertised.
      material: 'pla',
      finish: 'Fastställs före produktion',
      printTimeHours: 0,
      dimensions: { width: 0, depth: 0, height: 0 },
      weightGrams: 0,
      specificationsPending: true,
      colors: [concept.colors],
      highlights: [
        concept.tagline,
        'Text, mått och utförande bekräftas efter ditt önskemål',
        'Designvisualisering – pris och leveranstid meddelas i offerten',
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
    if (!image) throw new Error('Skyltens produktbild saknas.');
    const { saleReferencePrice: _unused, ...fields } = input;
    additions.push({
      ...fields, id, articleKey: 'migration:' + concept.slug,
      image: { ...image, url: `/images/catalog-seed/${image.id}.webp` },
    });
  }
  return { ...catalog, products: [...catalog.products, ...additions], appliedUpdates: [...(catalog.appliedUpdates ?? []), otherSignUpdateId] };
}
