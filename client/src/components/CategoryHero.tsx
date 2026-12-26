import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import type { Category } from '../types';
import { categoryLanding, categoryPath } from '../lib/categoryLanding';
import { signCategoryIds } from '../lib/categoryHierarchy';
import { Icon } from './Icon';
import { PageHeader } from './PageHeader';
import { ResponsiveImage } from './ResponsiveImage';

export function CategoryHero({ category, empty, parent }: { category: Category; empty: boolean; parent?: Category }) {
  const landing = categoryLanding(category);
  if (!landing.image) return <PageHeader eyebrow="Butik" title={category.name} text={landing.intro}
    crumbs={[{ to: '/produkter', label: 'Produkter' }, ...(parent ? [{to: categoryPath(parent.id), label: parent.name}] : [])]} />;
  return (
    <section
      className={`category-hero${landing.dark ? ' category-hero-dark' : ''}${landing.aspect === '3:2' ? ' category-hero-tall' : ''}`}
      style={{ '--category-hero-color': landing.color } as CSSProperties}
      aria-labelledby="category-title"
    >
      <ResponsiveImage className="category-hero-art" src={landing.image} alt="" width={landing.aspect === '3:2' ? 1536 : 1920}
        height={landing.aspect === '3:2' ? 1024 : 800} loading="eager" decoding="async" fetchPriority="high" />
      <div className="category-hero-copy">
        <nav className="category-hero-crumbs" aria-label="Brödsmulor">
          <Link to="/">Start</Link><span aria-hidden="true"> / </span><Link to="/produkter">Produkter</Link>
          {parent && <><span aria-hidden="true"> / </span><Link to={categoryPath(parent.id)}>{parent.name}</Link></>}
        </nav>
        <span className="category-hero-eyebrow">Design av Formlabb</span>
        <h1 id="category-title">{category.name}</h1>
        <p>{landing.intro}</p>
        {empty
          ? <Link className="btn" to="/egen-print?offert=1">Få prisförslag <Icon name="arrowRight" size={17} /></Link>
          : <a className="btn" href="#collection-products">Upptäck produkterna <Icon name="arrowRight" size={17} /></a>}
        {signCategoryIds.has(category.id) && <Link className="btn category-hero-designer" to="/designa-skylt">Designa din egen skylt <Icon name="arrowRight" size={17} /></Link>}
      </div>
    </section>
  );
}
