import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { To } from 'react-router';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { ResponsiveImage } from './ResponsiveImage';
import { christmasImage } from '../lib/christmas';
import { categoryGroups } from '../lib/categoryHierarchy';

type Choice = { id: string; name: string; parentId?: string };
type CategoryVisual = { icon: IconName; image?: string };

// Existing Formlabb campaign images and public product images from their own categories.
// New/empty categories keep a neutral pictogram rather than suggesting unlisted products.
const categoryVisuals: Record<string, CategoryVisual> = {
  alla: { icon: 'grid', image: '/images/themes/nordic.webp' },
  inredning: { icon: 'home', image: '/images/products/terra-vaxtkruka.webp' },
  kontor: { icon: 'desk', image: '/images/products/grid-skrivbordsorganiserare.webp' },
  kok: { icon: 'kitchen', image: '/images/products/brew-kaffedripp.webp' },
  prylar: { icon: 'hobby', image: '/images/products/flexi-drake.webp' },
  tillbehor: { icon: 'cube', image: '/images/products/wave-vaggkrokar.webp' },
  julkollektionen: { icon: 'tree', image: christmasImage },
  halloween: { icon: 'pumpkin', image: '/images/campaign/halloween-collection.webp' },
  'bar-restaurang': { icon: 'kitchen', image: '/api/uploads/d81091fe7b9345bb452f27626e19a0c4' },
  badrum: { icon: 'cube', image: '/api/uploads/98b833047039b4655654bcefc9fad1cb' },
  klickers: { icon: 'hobby' },
  skyltar: { icon: 'file' },
  'namnbrickor-skyltar': { icon: 'file' },
  'ovriga-skyltar': { icon: 'file' },
  lampor: { icon: 'sparkle', image: '/images/products/luna-manlampa.webp' },
  snusdosor: { icon: 'cube', image: '/api/uploads/744f70239dcbf1403c06d8e89651dfa6' },
  specialbestallningar: { icon: 'gear', image: '/api/uploads/0909536be6a40b6b7a140d24e085ae37' },
  nyar: { icon: 'sparkle', image: '/images/themes/nyar.webp' },
};

function CategoryPicture({ id }: { id: string }) {
  const visual: CategoryVisual = categoryVisuals[id] ?? { icon: 'grid' };
  return <span className="shop-category-picture" aria-hidden="true">
    <Icon name={visual.icon} size={29} />
    {visual.image && <ResponsiveImage
      src={visual.image}
      alt=""
      loading="lazy"
      sizes="(max-width: 700px) 140px, 190px"
      onError={event => {
        // ResponsiveImage retries the original upload first; hide a truly failed image.
        const image = event.currentTarget;
        if (!visual.image!.startsWith('/api/uploads/') || image.currentSrc.endsWith(visual.image!)) image.style.visibility = 'hidden';
      }}
    />}
  </span>;
}

export function ShopCategories({ category, choices, categoryLink, overview }: {
  category: string;
  choices: Choice[];
  categoryLink: (id: string) => To;
  overview: boolean;
}) {
  const [open, setOpen] = useState<boolean | undefined>(undefined);
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const defaultOverview = category === 'alla' && overview && open === undefined;
  const expanded = open ?? defaultOverview;
  const selected = choices.find(entry => entry.id === category);
  return (
    <nav className="shop-categories" aria-label="Handla efter kategori">
      <div className="shop-categories-row">
        <h2 className="shop-categories-title">
          {selected && category !== 'alla' && <CategoryPicture id={category} />}
          <span>
            <span className="shop-category-caption">{category === 'alla' ? 'Handla efter kategori' : 'Vald kategori'}</span>
            {category !== 'alla' && <strong>{selected?.name ?? category}</strong>}
          </span>
        </h2>
        <button ref={toggle} className="shop-category-toggle" type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => setOpen(!expanded)}>
          <Icon name="grid" size={18} />
          <span>Kategorier</span>
          <Icon name="chevronDown" size={16} />
        </button>
      </div>
      <ul className={`shop-category-grid${defaultOverview ? ' shop-category-grid-overview' : ''}`} id={panelId} hidden={!expanded}>
        {categoryGroups(choices).map(({category: entry, children}) => (
          <li key={entry.id} className={children.length ? "shop-category-family" : undefined}>
            <Link
              className="shop-category-card"
              to={categoryLink(entry.id)}
              aria-current={entry.id === category ? 'page' : undefined}
              onClick={event => {
                if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                setOpen(false);
                toggle.current?.focus();
              }}
            >
              <CategoryPicture id={entry.id} />
              <span>{entry.name}</span>
            </Link>
            {children.length > 0 && <ul className="shop-category-children" aria-label={`Underkategorier till ${entry.name}`}>
              {children.map(child => <li key={child.id}><Link to={categoryLink(child.id)} aria-current={child.id === category ? 'page' : undefined} onClick={() => setOpen(false)}>{child.name}</Link></li>)}
            </ul>}
          </li>
        ))}
      </ul>
    </nav>
  );
}
