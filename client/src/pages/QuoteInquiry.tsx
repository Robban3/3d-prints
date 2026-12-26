import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { TextAreaField, TextField } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { nameSignSlugs, otherSignSlugs } from '../lib/productAvailability';
import { ApiError, fetchProduct, sendQuoteInquiry } from '../lib/api';
import type { Product } from '../types';

const fileTypes = '.stl,.obj,.3mf,.step,.stp,.f3d';
const photoTypes = '.png,.jpg,.jpeg,image/png,image/jpeg';
const dimensionFields = [
  ['height', 'Höjd (mm)'],
  ['width', 'Bredd (mm)'],
  ['depth', 'Djup (mm)'],
] as const;
const photoViews = [
  ['photoFront', 'Framifrån'],
  ['photoBack', 'Bakifrån'],
  ['photoLeft', 'Vänster'],
  ['photoRight', 'Höger'],
] as const;

type DraftField = 'description' | typeof dimensionFields[number][0];
type Draft = Record<DraftField, string>;

function productDraft(product: Product, sizeId: string): Draft {
  const size = sizeId ? product.sizes?.find(option => option.id === sizeId) : product.sizes?.[0];
  const dimensions = sizeId && !size ? undefined : size?.dimensions ?? product.dimensions;
  const draft: Draft = { description: 'Produkt: ' + product.name + '\n', height: '', width: '', depth: '' };
  // Mått på en designvisualisering är inte verifierade. Positiva enskilda
  // mått kan däremot vara kända även om andra specifikationer saknas.
  if (!product.dimensionsEstimated && dimensions) {
    for (const [field] of dimensionFields) {
      const value = dimensions[field];
      if (Number.isFinite(value) && value >= 0.1 && value <= 100000) draft[field] = String(value);
    }
  }
  return draft;
}

export function QuoteInquiry() {
  const [params] = useSearchParams();
  const slug = params.get('produkt') ?? '';
  const sizeId = params.get('storlek') ?? '';
  // Byte till en ny vald produkt startar en ny förfrågan, medan ett sent
  // svar för samma produkt aldrig skriver över kundens ändringar.
  return <QuoteForm key={JSON.stringify([slug, sizeId])} slug={slug} sizeId={sizeId} />;
}

function QuoteForm({ slug, sizeId }: { slug: string; sizeId: string }) {
  const personalizedSign = (nameSignSlugs as readonly string[]).includes(slug);
  const otherSign = (otherSignSlugs as readonly string[]).includes(slug);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const confirmation = useRef<HTMLHeadingElement>(null);
  const [productName, setProductName] = useState('');
  const [productLoading, setProductLoading] = useState(Boolean(slug));
  const [productUnavailable, setProductUnavailable] = useState(false);
  const [draft, setDraft] = useState<Draft>({ description: '', height: '', width: '', depth: '' });
  const touched = useRef<Set<DraftField>>(new Set());

  function updateDraft(name: DraftField, value: string) {
    touched.current.add(name);
    setDraft(current => ({ ...current, [name]: value }));
  }

  useEffect(() => {
    if (!slug) return;
    if (!/^[a-z0-9-]{1,200}$/.test(slug)) {
      setProductUnavailable(true);
      setProductLoading(false);
      return;
    }
    let active = true;
    function failed() {
      if (!active) return;
      active = false;
      setProductUnavailable(true);
      setProductLoading(false);
    }
    const timeout = window.setTimeout(failed, 8000);
    void fetchProduct(slug).then(({ product }) => {
      if (!active) return;
      if (product.slug !== slug || product.published === false || !product.name.trim()) {
        failed();
        return;
      }
      window.clearTimeout(timeout);
      setProductName(product.name);
      const values = productDraft(product, sizeId);
      setDraft(current => {
        const next = { ...current };
        for (const field of Object.keys(values) as DraftField[]) {
          if (!touched.current.has(field)) next[field] = values[field];
        }
        return next;
      });
      setProductLoading(false);
      active = false;
    }).catch(() => {
      window.clearTimeout(timeout);
      failed();
    });
    return () => { active = false; window.clearTimeout(timeout); };
  }, [slug, sizeId]);

  useEffect(() => {
    if (sent) confirmation.current?.focus();
  }, [sent]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || productLoading) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    setError('');
    setFields({});
    if (productName) {
      const prefix = 'Produkt: ' + productName;
      const description = String(data.get('description') ?? '');
      // Behåll kopplingen även om kunden skriver en helt ny beskrivning.
      if (description.split('\n')[0] !== prefix) {
        const withProduct = prefix + '\n' + description;
        if (withProduct.length > 2000) {
          setFields({ description: 'Förkorta beskrivningen något så att produktnamnet får plats.' });
          return;
        }
        data.set('description', withProduct);
      }
    }
    const fileErrors: Record<string, string> = {};
    for (const [field, limit] of [['model', 8], ...photoViews.map(([name]) => [name, 4] as const)] as const) {
      const input = form.elements.namedItem(field);
      const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
      if (!file?.name) data.delete(field);
      else if (!file.size || file.size > limit * 1024 * 1024) {
        fileErrors[field] = `Filen får inte vara tom eller större än ${limit} MB.`;
      } else if (field !== 'model' && !/\.(png|jpe?g)$/i.test(file.name)) {
        fileErrors[field] = 'Välj en PNG- eller JPG-bild.';
      } else data.set(field, file);
    }
    if (Object.keys(fileErrors).length) {
      setFields(fileErrors);
      return;
    }

    setBusy(true);
    try {
      await sendQuoteInquiry(data);
      setSent(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Något gick fel. Försök igen.');
      if (caught instanceof ApiError) setFields(caught.fields);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Egen print"
        title="Få prisförslag på 3D-print"
        text="Beskriv vad du behöver så återkommer vi via mejl. Du behöver varken ha en 3D-fil eller ange adress."
      />
      <section className="section">
        <div className="container">
          <div className="panel stack" style={{ maxWidth: 680, marginInline: 'auto', gap: 20 }}>
            {sent ? (
              <>
                <h2 tabIndex={-1} ref={confirmation}>Tack! Din förfrågan är skickad.</h2>
                <p>Vi återkommer till din e-postadress. Ingen beställning har lagts.</p>
              </>
            ) : (
              <form className="stack" style={{ gap: 18 }} onSubmit={submit}>
                {productLoading && <p className="dim" role="status">Hämtar produktuppgifter…</p>}
                {productName && <p className="notice" role="status">Offert för <strong>{productName}</strong>. Kända mått fylls i automatiskt.</p>}
                {productUnavailable && <p className="notice" role="status">Produktuppgifterna kunde inte hämtas. Beskriv produkten och ange önskade mått nedan.</p>}
                <TextField name="name" label="Namn" autoComplete="name" required showRequiredIndicator maxLength={120} error={fields.name} />
                <TextField name="email" label="E-post" type="email" autoComplete="email" required showRequiredIndicator maxLength={254} error={fields.email} />
                {otherSign && <p className="field-hint" id="sign-text-hint">Skriv önskad text, placering och fäste i beskrivningen nedan. Texten på produktbilden är bara ett exempel.</p>}
                {personalizedSign && <p className="field-hint" id="sign-text-hint">Skriv önskat namn eller annan text i beskrivningen nedan. Namnet på produktbilden är bara ett exempel.</p>}
                <TextAreaField
                  name="description"
                  aria-describedby={personalizedSign || otherSign ? 'sign-text-hint' : undefined}
                  label="Vad vill du ha hjälp med?"
                  placeholder="Beskriv delen, antal och hur den ska användas."
                  value={draft.description}
                  onChange={event => updateDraft('description', event.target.value)}
                  required
                  showRequiredIndicator
                  minLength={10}
                  maxLength={2000}
                  rows={5}
                  error={fields.description}
                />
                <fieldset className="stack" style={{ minWidth: 0, border: 0, margin: 0, padding: 0, gap: 12 }}>
                  <legend style={{ fontWeight: 700, padding: 0, marginBottom: 8 }}>Önskade mått</legend>
                  <p className="dim">Ange ungefärliga yttermått i millimeter (mm). 15 cm = 150 mm. {productName && "Ändra förifyllda mått om du önskar en annan storlek."}</p>
                  <div className="grid-3">
                    {dimensionFields.map(([name, label]) => (
                      <TextField key={name} name={name} label={label} type="number" inputMode="decimal"
                        min={0.1} max={100000} step="any" required showRequiredIndicator error={fields[name]}
                        value={draft[name]} onChange={event => updateDraft(name, event.target.value)} />
                    ))}
                  </div>
                </fieldset>
                <TextField
                  name="model"
                  type="file"
                  label="3D-fil (valfritt)"
                  accept={fileTypes}
                  hint="Högst 8 MB. Har du en större fil? Skicka förfrågan utan fil så kan vi komma överens om hur du skickar den."
                  error={fields.model}
                />
                <fieldset className="stack" style={{ minWidth: 0, border: 0, margin: 0, padding: 0, gap: 12 }}>
                  <legend style={{ fontWeight: 700, padding: 0, marginBottom: 8 }}>Referensbilder (valfritt)</legend>
                  <p className="dim">Har du ingen 3D-fil? Skicka gärna foton rakt framifrån, bakifrån och från båda sidor, så kan vi bedöma om delen går att modellera. Lägg gärna en linjal bredvid delen på en bild. PNG eller JPG, högst 4 MB per bild.</p>
                  {photoViews.map(([name, label]) => (
                    <TextField key={name} name={name} label={label} type="file" accept={photoTypes} error={fields[name]} />
                  ))}
                </fieldset>
                <p className="dim">Vi använder dina uppgifter för att svara på förfrågan. <Link to="/integritet">Så hanterar vi personuppgifter.</Link></p>
                {error && <p className="notice notice-error" role="alert">{error}</p>}
                <button className="btn" type="submit" disabled={busy || productLoading}>
                  {busy ? 'Skickar…' : 'Skicka förfrågan'}
                </button>
              </form>
            )}
            <Link className="link-arrow" to="/egen-print">Till det vanliga beställningsformuläret</Link>
          </div>
        </div>
      </section>
    </>
  );
}
