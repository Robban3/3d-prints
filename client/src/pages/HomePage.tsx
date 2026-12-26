import { ResponsiveImage } from '../components/ResponsiveImage';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ProductCard } from '../components/ProductCard';
import { SeasonHero } from '../components/SeasonHero';
import { useAppearance } from '../lib/appearance';
import { themeFor } from '../lib/themes';
import { TrustBar } from '../components/TrustBar';
import { UploadDropzone } from '../components/UploadDropzone';
import { Icon, type IconName } from '../components/Icon';
import { fetchConfig, fetchProducts } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import type { UploadedFile } from '../types';

const shopShortcuts: Array<{ id: string; label: string; icon: IconName }> = [
  { id: 'inredning', label: 'Hem & inredning', icon: 'home' },
  { id: 'kok', label: 'Kök & servering', icon: 'kitchen' },
  { id: 'kontor', label: 'Kontor & skrivbord', icon: 'desk' },
  { id: 'prylar', label: 'Prylar & lek', icon: 'hobby' },
];

const steps: Array<{ title: string; text: string }> = [
  { title: 'Ladda upp din 3D-fil', text: 'Vi kontrollerar och analyserar modellen' },
  { title: 'Få offert & välj material', text: 'Du får prisförslag och besked om leveranstid' },
  { title: 'Vi printar din produkt', text: 'Kvalitetskontroll och efterbearbetning' },
  { title: 'Leverans till dig', text: 'Spårbar frakt efter färdig produktion' },
];

export function HomePage() {
  const { theme } = useAppearance();
  const design = themeFor(theme);
  const navigate = useNavigate();
  const { data, loading, error } = useAsync(() => fetchProducts(), []);
  const config = useAsync(() => fetchConfig(), []);
  const [uploaded, setUploaded] = useState<UploadedFile | null>(null);

  const products = data?.products ?? [];
  const popular = [...products]
    .filter(product => (theme === 'nyar' ? product.category === 'nyar' : product.featured) && product.published !== false)
    .sort((a, b) => b.rating * b.reviewCount - a.rating * a.reviewCount)
    .slice(0, 4);
  return (
    <>
      <SeasonHero />

      <section className="container home-category-navigation" aria-labelledby="home-category-heading">
        <div className="home-category-heading">
          <h2 id="home-category-heading">Handla efter kategori</h2>
          <Link className="link-arrow" to="/produkter">
            Alla kategorier <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <nav className="home-category-grid" aria-labelledby="home-category-heading">
          {shopShortcuts.map(({ id, label, icon }) => (
            <Link key={id} to={`/produkter?kategori=${id}`}>
              <Icon name={icon} size={22} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </section>
      <section className="section featured-collection" aria-labelledby="featured-heading">
        <div className="container">
          <div className="collection-heading">
            <h2 id="featured-heading">{theme === 'nordic' ? 'Utvalt för dig' : design.collection}</h2>
            <span className="collection-rule" aria-hidden="true" />
            <Link className="link-arrow" to={theme === 'nyar' ? '/produkter?kategori=nyar' : '/produkter'}>
              {theme === 'nyar' ? 'Visa hela nyårskollektionen' : 'Visa alla produkter'}
              <Icon name="arrowRight" size={16} />
            </Link>
          </div>

          {loading ? (
            <div className="product-grid home-products">
              {Array.from({ length: 4 }, (_, index) => (
                <div className="skeleton" key={index} />
              ))}
            </div>
          ) : error ? <p className="notice notice-error" role="alert">Kunde inte hämta produkterna. Försök ladda om sidan.</p> : popular.length === 0 ? <p className="muted">Nya favoriter är på väg. Titta gärna in igen snart.</p> : (
            <div className="product-grid home-products">
              {popular.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

        </div>
      </section>

      {theme !== 'nyar' && <section className="season-section container" aria-label="Inspiration inför julen">
        <div className="season-intro"><div className="collection-heading"><h2>Gör plats för julen</h2><span className="collection-rule" aria-hidden="true" /></div><h3>Lite mer personligt. Lite mer du.</h3><p>Upptäck 3D-printade inredningsdetaljer, unika julklappar och personliga skatter – alla formgivna och tillverkade lokalt i Sverige.</p></div>
        <Link className="season-card photo-card" to="/julkollektionen"><ResponsiveImage src="/images/campaign/gifts.webp" alt="Spiralvas, julstjärna och inslagen julklapp" loading="lazy" sizes="(max-width: 700px) 100vw, 50vw" /><span className="photo-card-copy"><strong>Presenter med personlighet</strong><span>Unika gåvor som håller länge.</span></span><Icon name="arrowRight" size={22} /></Link>
        <Link className="season-card photo-card" to="/egen-print"><ResponsiveImage src="/images/campaign/wrapping.webp" alt="Händer som knyter ett vinrött band kring en julklapp" loading="lazy" sizes="(max-width: 700px) 100vw, 50vw" /><span className="photo-card-copy"><strong>Din idé, vår verkstad</strong><span>Vi 3D-printar din design.</span></span><Icon name="arrowRight" size={22} /></Link>
      </section>}


      <section className="home-workshop">
        <ResponsiveImage className="workshop-photo" src="/images/campaign/printing.webp" alt="En spiralvas växer fram i 3D-skrivaren" loading="lazy" sizes="(max-width: 700px) 100vw, 50vw" />
        <div className="workshop-content">
          <div className="custom-pitch">
            <h2>
              3D-print på beställning
              <br />
              <span className="accent-text">i Göteborg</span>
            </h2>
            <p className="muted">
              Behöver du en reservdel, en prototyp eller en liten serie? Vi 3D-printar i vår egen
              verkstad. Ladda upp en 3D-fil eller beskriv vad du behöver, så återkommer vi med ett prisförslag.
            </p>
            <Link className="btn" to="/egen-print?offert=1">Få prisförslag</Link>
          </div>

          <div>
            <UploadDropzone
              accepted={config.data?.upload.extensions ?? ['.stl', '.obj', '.3mf']}
              maxBytes={config.data?.upload.maxBytes ?? 100 * 1024 * 1024}
              uploaded={uploaded}
              onUploaded={(file) => {
                setUploaded(file);
                // Filen följer med till formuläret, så den inte behöver laddas upp igen.
                if (file) navigate('/egen-print', { state: { uploaded: file } });
              }}
            />
            <p className="center" style={{ marginTop: 14, marginBottom: 0 }}>
              <Link className="link-arrow" to="/material">
                Läs mer om våra material
                <Icon name="arrowRight" size={16} />
              </Link>
            </p>
          </div>

          <div className="workshop-steps" aria-label="Så här fungerar det">
            {steps.map((step, index) => (
              <div className="step" key={step.title}>
                <span className="step-num">{index + 1}</span>
                <span>
                  <strong>{step.title}</strong>
                  <span>{step.text}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="home-trust">
        <div className="container"><TrustBar /></div>
      </div>
    </>
  );
}
