import { categoryPath } from '../lib/categoryLanding';
import { categoryGroups } from '../lib/categoryHierarchy';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useCart } from '../lib/cart';
import { fetchConfig } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { Icon, type IconName } from './Icon';
import { Logo } from './Logo';
import './HeaderMobile.css';

const links = [
  { to: '/material', label: 'Material' },
  { to: '/sa-funkar-det', label: 'Så funkar det' },
  { to: '/om-oss', label: 'Om oss' },
  { to: '/kontakt', label: 'Kontakt' },
];

const categoryIcons: Record<string, IconName> = {
  inredning: 'home', kontor: 'desk', kok: 'kitchen', prylar: 'hobby',
  skyltar: 'sign', 'namnbrickor-skyltar': 'sign', 'ovriga-skyltar': 'sign',
  tillbehor: 'cube', julkollektionen: 'tree', halloween: 'pumpkin', nyar: 'sparkle',
};
const seasonalIds = new Set(['julkollektionen', 'halloween', 'nyar']);

export function Header() {
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const menuId = useId();
  const mobileMenuId = useId();
  const searchId = useId();
  const config = useAsync(() => fetchConfig(), []);
  const [shopOpen, setShopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState('');
  const shopRef = useRef<HTMLDivElement>(null);
  const shopTrigger = useRef<HTMLButtonElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const mobileMenu = useRef<HTMLElement>(null);
  const mobileFirstLink = useRef<HTMLAnchorElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const searchPanel = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const categories = config.data?.categories ?? [];
  const regularCategories = categories.filter((category) => !seasonalIds.has(category.id));
  const seasonalCategories = categories.filter((category) => seasonalIds.has(category.id));

  useEffect(() => {
    setShopOpen(false);
    setMobileOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mobileViewport = window.matchMedia('(max-width: 900px)');
    function onViewportChange(event: MediaQueryListEvent) {
      if (event.matches) setShopOpen(false);
      else setMobileOpen(false);
    }
    mobileViewport.addEventListener('change', onViewportChange);
    return () => mobileViewport.removeEventListener('change', onViewportChange);
  }, []);

  // Menyn ska stängas när man klickar utanför den eller trycker Escape.
  useEffect(() => {
    if (!shopOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!shopRef.current?.contains(event.target as Node)) setShopOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setShopOpen(false);
        shopTrigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [shopOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    mobileFirstLink.current?.focus({ preventScroll: true });
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!mobileMenu.current?.contains(target) && !mobileTrigger.current?.contains(target)) setMobileOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        mobileTrigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    searchInput.current?.focus();
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!searchPanel.current?.contains(target) && !searchTrigger.current?.contains(target)) setSearchOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSearchOpen(false);
        searchTrigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [searchOpen]);

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const query = term.trim();
    navigate(query ? `/produkter?sok=${encodeURIComponent(query)}` : '/produkter');
    setSearchOpen(false);
    setTerm('');
  }

  return (
    <header className="site-header">
      <div className="container site-header-row">
        <Link to="/" className="brand">
          <Logo />
        </Link>

        <nav className="nav site-header-desktop-nav" aria-label="Huvudmeny">
          <div className="nav-group" ref={shopRef} onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setShopOpen(false);
          }}>
            <button
              type="button"
              className="nav-trigger"
              ref={shopTrigger}
              aria-expanded={shopOpen}
              aria-controls={menuId}
              onClick={() => { setSearchOpen(false); setShopOpen((open) => !open); }}
            >
              Butik
              <Icon name="chevronDown" size={15} />
            </button>
            {shopOpen && (
              <div className="nav-menu" id={menuId}>
                <div className="nav-menu-list">
                  <Link className="nav-menu-all" to="/produkter" onClick={() => setShopOpen(false)}>
                    <Icon name="bag" size={24} />
                    <span>Alla produkter</span>
                    <Icon name="chevronRight" size={16} className="nav-menu-arrow" />
                  </Link>
                  {[regularCategories, seasonalCategories].map((group, index) => (
                    <div key={index} className={index === 1 && group.length ? 'nav-menu-seasonal' : undefined}>
                      {categoryGroups(group).map(({category, children}) => (
                        <div key={category.id}>
                        <Link
                          to={categoryPath(category.id)}
                          onClick={() => setShopOpen(false)}
                        >
                          <Icon name={categoryIcons[category.id] ?? 'grid'} size={24} />
                          <span>{category.name}</span>
                          <Icon name="chevronRight" size={16} className="nav-menu-arrow" />
                        </Link>
                        {children.length > 0 && <div className="nav-category-children" aria-label={`Underkategorier till ${category.name}`}>
                          {children.map(child => <Link key={child.id} to={categoryPath(child.id)} onClick={() => setShopOpen(false)}><Icon name={categoryIcons[child.id] ?? 'grid'} size={18} /><span>{child.name}</span><Icon name="chevronRight" size={16} className="nav-menu-arrow" /></Link>)}
                        </div>}
                        </div>
                      ))}
                    </div>
                  ))}
                  <Link to="/fyndhornan" onClick={() => setShopOpen(false)}><Icon name="bag" size={24} /><span>Fyndhörnan</span><Icon name="chevronRight" size={16} className="nav-menu-arrow" /></Link>
                </div>
              </div>
            )}
          </div>
          <NavLink to="/egen-print" className={({ isActive }) => (isActive ? 'active' : '')}>Egen print</NavLink>
          <NavLink to="/litofan" className={({ isActive }) => (isActive ? 'active' : '')}>Foto till 3D</NavLink>
          {links.filter((link) => link.to === '/om-oss').map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => (isActive ? 'active' : '')}
            >
              {link.label}
            </NavLink>
          ))}
          <NavLink to="/fyndhornan" className={({ isActive }) => (isActive ? 'active' : '')}>Fyndhörnan</NavLink>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            ref={searchTrigger}
            aria-label="Sök bland produkterna"
            aria-expanded={searchOpen}
            aria-controls={searchId}
            onClick={() => {
              setMobileOpen(false);
              setShopOpen(false);
              setSearchOpen((open) => !open);
            }}
          >
            <Icon name="search" />
          </button>
          <Link
            to="/varukorg"
            className="icon-btn"
            aria-label={`Varukorg med ${itemCount} artiklar`}
          >
            <Icon name="bag" size={24} />
            <span className="cart-badge">{itemCount}</span>
          </Link>
          <button
            type="button"
            className="icon-btn site-header-mobile-toggle"
            ref={mobileTrigger}
            aria-label={mobileOpen ? 'Stäng meny' : 'Öppna meny'}
            aria-expanded={mobileOpen}
            aria-controls={mobileMenuId}
            onClick={() => {
              setShopOpen(false);
              setSearchOpen(false);
              setMobileOpen((open) => !open);
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d={mobileOpen ? 'M6 6l12 12M18 6L6 18' : 'M3.5 6.5h17M3.5 12h17M3.5 17.5h17'} />
            </svg>
          </button>
        </div>
      </div>

      <nav
        className="site-header-mobile-nav"
        id={mobileMenuId}
        aria-label="Mobil huvudmeny"
        hidden={!mobileOpen}
        ref={mobileMenu}
        onBlur={(event) => {
          const next = event.relatedTarget as Node | null;
          if (next && !event.currentTarget.contains(next) && !mobileTrigger.current?.contains(next)) setMobileOpen(false);
        }}
      >
        {mobileOpen && <>
          <Link className="mobile-nav-shop" ref={mobileFirstLink} to="/produkter" onClick={() => setMobileOpen(false)}>
            <Icon name="bag" size={23} />
            <span>Alla produkter</span>
            <Icon name="chevronRight" size={16} />
          </Link>
          <div className="mobile-nav-quick">
            <NavLink to="/egen-print" onClick={() => setMobileOpen(false)}><Icon name="cube" />Egen print</NavLink>
            <NavLink to="/litofan" onClick={() => setMobileOpen(false)}><Icon name="sparkle" />Foto till 3D</NavLink>
            <NavLink to="/fyndhornan" onClick={() => setMobileOpen(false)}><Icon name="bag" />Fyndhörnan</NavLink>
            <NavLink to="/om-oss" onClick={() => setMobileOpen(false)}><Icon name="home" />Om oss</NavLink>
          </div>
          {[
            { label: 'Kategorier', entries: regularCategories },
            { label: 'Säsong', entries: seasonalCategories },
          ].filter((group) => group.entries.length).map((group) => (
            <div className="mobile-nav-group" key={group.label}>
              <p>{group.label}</p>
              {categoryGroups(group.entries).map(({category, children}) => (
                <div key={category.id}>
                <Link
                  to={categoryPath(category.id)}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon name={categoryIcons[category.id] ?? 'grid'} size={21} />
                  <span>{category.name}</span>
                  <Icon name="chevronRight" size={16} />
                </Link>
                {children.length > 0 && <div className="nav-category-children" aria-label={`Underkategorier till ${category.name}`}>
                  {children.map(child => <Link key={child.id} to={categoryPath(child.id)} onClick={() => setMobileOpen(false)}><Icon name={categoryIcons[child.id] ?? 'grid'} size={18} /><span>{child.name}</span><Icon name="chevronRight" size={16} /></Link>)}
                </div>}
                </div>
              ))}
            </div>
          ))}
        </>}
      </nav>

      {searchOpen && (
        <div className="header-search" id={searchId} ref={searchPanel}>
          <form className="container" onSubmit={submitSearch} role="search">
            <input
              ref={searchInput}
              className="input"
              type="search"
              placeholder="Sök efter produkt, t.ex. kruka eller kabelhållare"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
            <button type="submit" className="btn">
              Sök
            </button>
          </form>
        </div>
      )}
    </header>
  );
}
