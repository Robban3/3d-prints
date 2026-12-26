import { ResponsiveImage } from '../components/ResponsiveImage';
import { useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ProductCard } from '../components/ProductCard';
import { fetchConfig, fetchProducts } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { PageHeader } from '../components/PageHeader';
import { ShopCategories } from '../components/ShopCategories';
import { Icon } from '../components/Icon';
import './shop-page.css';
import type { Product } from '../types';
import { isQuoteOnlyProduct } from '../lib/productAvailability';
import { productPrice } from '../lib/productPrice';
import { christmasCategory, christmasImage, christmasIntro, christmasPath } from '../lib/christmas';

type SortId = 'popular' | 'price-asc' | 'price-desc' | 'name';

function sortByPrice(direction: 1 | -1) {
  return (a: Product, b: Product) => {
    const quoteA = isQuoteOnlyProduct(a) && a.price === 0;
    const quoteB = isQuoteOnlyProduct(b) && b.price === 0;
    if (quoteA || quoteB) return Number(quoteA) - Number(quoteB);
    return direction * (productPrice(a).price - productPrice(b).price);
  };
}

const sorters: Record<SortId, (a: Product, b: Product) => number> = {
  popular: (a, b) => b.rating * b.reviewCount - a.rating * a.reviewCount,
  'price-asc': sortByPrice(1),
  'price-desc': sortByPrice(-1),
  name: (a, b) => a.name.localeCompare(b.name, 'sv'),
};

const sortLabels: Array<{ id: SortId; label: string }> = [
  { id: 'popular', label: 'Populärast' },
  { id: 'price-asc', label: 'Lägsta pris' },
  { id: 'price-desc', label: 'Högsta pris' },
  { id: 'name', label: 'Namn A–Ö' },
];

export function ShopPage({ bargains = false, christmasLanding = false }: { bargains?: boolean; christmasLanding?: boolean }) {
  const [params, setParams] = useSearchParams();
  const category = christmasLanding ? christmasCategory : (params.get('kategori') ?? 'alla');
  const christmas = !bargains && category === christmasCategory;
  const halloween = !bargains && category === 'halloween';
  // Sökningen bor i URL:en, så att headerns sökruta och delade länkar slår
  // igenom även när butiken redan är öppen.
  const search = params.get('sok') ?? '';
  const [material, setMaterial] = useState('alla');
  const [sort, setSort] = useState<SortId>('popular');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const filterToggle = useRef<HTMLButtonElement>(null);

  const config = useAsync(() => fetchConfig(), []);
  const { data, loading, error } = useAsync(() => fetchProducts({ category }), [category]);

  const visible = useMemo(() => {
    const term = search.toLowerCase().trim();
    const filtered = (data?.products ?? [])
      .filter(product => !bargains || (!isQuoteOnlyProduct(product) && productPrice(product).sale))
      .filter((product) => material === 'alla' || product.material === material)
      .filter((product) =>
        term
          ? [product.name, product.tagline, product.description]
              .join(' ')
              .toLowerCase()
              .includes(term)
          : true,
      );
    return [...filtered].sort(sorters[sort]);
  }, [data, search, material, sort, bargains]);

  function categoryParams(id: string) {
    const next = new URLSearchParams(params);
    if (id === 'alla') next.delete('kategori');
    else next.set('kategori', id);
    return next;
  }

  function categoryLink(id: string) {
    const next = categoryParams(id);
    if (id === christmasCategory) {
      next.delete('kategori');
      return { pathname: christmasPath, search: next.toString() };
    }
    return { pathname: '/produkter', search: next.toString() };
  }

  function setSearch(term: string) {
    const next = new URLSearchParams(params);
    if (term) next.set('sok', term);
    else next.delete('sok');
    setParams(next, { replace: true });
  }

  const categories = config.data?.categories ?? [];
  const materials = config.data?.materials ?? [];
  const active = categories.find((entry) => entry.id === category);
  const categoryChoices = [{ id: 'alla', name: 'Alla produkter' }, ...categories.filter((entry) => entry.id !== 'alla')];

  const activeFilters = Number(material !== 'alla') + Number(sort !== 'popular') + Number(bargains && category !== 'alla');
  const activeMaterial = materials.find(entry => entry.id === material)?.name;
  return (
    <div className="shop-page">
      {christmas ? <section className="collection-banner" aria-label="Julkollektionen">
        <a href="#collection-products" aria-label="Upptäck julkollektionen – visa produkterna"><ResponsiveImage src={christmasImage} alt="En jul med personlig prägel – gröna och vinröda julkulor, benvita granar, stjärna och ett personligt namnornament" width="1357" height="762" /></a>
        <div className="collection-banner-mobile"><h1>En jul med personlig prägel</h1><p>3D-printat julpynt och personliga presenter.</p><a className="btn" href="#collection-products">Upptäck julkollektionen</a></div>
        <h1 className="sr-only collection-banner-desktop-title">Julkollektionen</h1>
      </section> : halloween ? <section className="container halloween-collection-banner" aria-label="Halloweenkollektionen">
        <div className="halloween-collection-copy">
          <span className="eyebrow">Halloween hos Formlabb</span>
          <h1>Lite kusligare.<br />Mycket mer du.</h1>
          <p>3D-printade detaljer för höstens mysigaste och kusligaste stunder.</p>
          <a className="btn" href="#collection-products">Upptäck Halloween <span aria-hidden="true">→</span></a>
        </div>
        <ResponsiveImage src="/images/campaign/halloween-collection.webp" alt="Orange pumpa, benvitt spöke och mörka fladdermöss i ett varmt Halloween-stilleben" width="1536" height="1024" />
      </section> : <PageHeader
        eyebrow="Butik"
        title={bargains ? 'Fyndhörnan' : active ? active.name : 'Alla produkter'}
        text={
          bargains ? 'Utvalda produkter till lägre pris. Hitta en favorit bland våra aktuella fynd.' : active
            ? active.description
            : 'Upptäck våra produkter, designade och 3D-printade i vår egen verkstad.'
        }
        crumbs={active ? [{ to: '/produkter', label: 'Produkter' }] : undefined}
      />}
      <section className={`section${christmas || halloween ? ' christmas-products' : ''}`} id="collection-products">
        <div className="container">
          {christmas && <p>{christmasIntro}</p>}
          {!bargains && <ShopCategories
            category={category}
            choices={categoryChoices}
            categoryLink={categoryLink}
            overview={!search}
          />}

          <div className="shop-filter-box">
            <div className="shop-filter-row">
              <div className="shop-search">
                <Icon name="search" size={18} />
                <input
                  className="input"
                  type="search"
                  aria-label="Sök"
                  placeholder="Sök produkt…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <button
                type="button"
                className="shop-filter-toggle"
                ref={filterToggle}
                aria-expanded={filtersOpen}
                aria-controls={filtersId}
                onClick={() => setFiltersOpen(open => !open)}
              >
                <span>Filtrera & sortera</span>
                {activeFilters > 0 && <span className="shop-filter-number" aria-label={` ${activeFilters} valda filter`}>{activeFilters}</span>}
                <Icon name="chevronDown" size={16} />
              </button>
            </div>

            <div id={filtersId} className="shop-filter-panel" hidden={!filtersOpen}>
              {bargains && <label>
                <span>Kategori</span>
                <select
                  className="select"
                  aria-label="Kategori"
                  value={category}
                  onChange={(event) => setParams(categoryParams(event.target.value), { replace: true })}
                >
                  <option value="alla">Alla kategorier</option>
                  {categories.map((entry) => (
                    <option key={entry.id} value={entry.id}>{entry.name}</option>
                  ))}
                </select>
              </label>}
              <label>
                <span>Material</span>
                <select
                  className="select"
                  aria-label="Material"
                  value={material}
                  onChange={(event) => setMaterial(event.target.value)}
                >
                  <option value="alla">Alla material</option>
                  {materials.map((entry) => (
                    <option key={entry.id} value={entry.id}>{entry.name}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Sortering</span>
                <select
                  className="select"
                  aria-label="Sortering"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortId)}
                >
                  {sortLabels.map((entry) => (
                    <option key={entry.id} value={entry.id}>Sortera: {entry.label}</option>
                  ))}
                </select>
              </label>
              <div className="shop-filter-actions">
                <button className="btn btn-ghost" type="button" onClick={() => {
                  setMaterial('alla'); setSort('popular');
                  if (bargains) setParams(categoryParams('alla'), { replace: true });
                }}>Rensa filter</button>
                <button className="btn" type="button" onClick={() => { setFiltersOpen(false); filterToggle.current?.focus(); }}>Visa produkter</button>
              </div>
            </div>
            {(activeMaterial || sort !== 'popular' || (bargains && active)) &&
              <p className="shop-active-filters dim">
                {[bargains && active?.name, activeMaterial, sort !== 'popular' && sortLabels.find(entry => entry.id === sort)?.label].filter(Boolean).join(' · ')}
              </p>}
          </div>

          {error && <p className="notice notice-error">{error}</p>}

          {loading ? (
            <div className="product-grid">
              {Array.from({ length: 12 }, (_, index) => (
                <div className="skeleton" key={index} />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="panel center">
              <h3>{bargains && !search && category === 'alla' && material === 'alla' ? 'Nya fynd är på väg' : 'Inga träffar'}</h3>
              <p className="muted">
                {bargains && !search && category === 'alla' && material === 'alla' ? 'Just nu har vi inga aktiva erbjudanden. Titta gärna in igen snart.' : `Vi hittade inga produkter som matchar dina val. Prova ett annat ord eller filter.`}
              </p>
            </div>
          ) : (
            <>
              <p className="shop-result-count dim" aria-live="polite">
                Visar {visible.length} produkter
              </p>
              <div className="product-grid">
                {visible.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
