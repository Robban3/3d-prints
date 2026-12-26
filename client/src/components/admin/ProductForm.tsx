import { useRef, useState } from 'react';
import { ProductArt } from '../ProductArt';
import { ResponsiveImage } from '../ResponsiveImage';
import { ApiError, uploadProductImage } from '../../lib/api';
import { TextAreaField, TextField } from '../Field';
import { formatPrice } from '../../lib/format';
import { isQuoteOnlyProduct } from '../../lib/productAvailability';
import { productPrice } from '../../lib/productPrice';
import type { ArtShape, ArtTone, Category, Material, Product, ProductDraft, SizeOption } from '../../types';

const SHAPES: Array<{ id: ArtShape; name: string }> = [
  { id: 'planter', name: 'Kruka' },
  { id: 'spiralVase', name: 'Vas' },
  { id: 'nexoVase', name: 'Skulptural bandvas' },
  { id: 'moonLamp', name: 'Lampa' },
  { id: 'headphoneStand', name: 'Hörlursställ' },
  { id: 'organizer', name: 'Organiserare' },
  { id: 'penHolder', name: 'Pennställ' },
  { id: 'spiceShelf', name: 'Hylla' },
  { id: 'diceTower', name: 'Torn' },
  { id: 'coffeeDripper', name: 'Tratt' },
  { id: 'phoneStand', name: 'Ställ' },
  { id: 'wallHook', name: 'Krok' },
  { id: 'cableClip', name: 'Klämmor' },
  { id: 'gearFidget', name: 'Kugghjul' },
  { id: 'dragon', name: 'Figur' },
];

const TONES: Array<{ id: ArtTone; name: string }> = [
  { id: 'benvit', name: 'Benvit' },
  { id: 'grafit', name: 'Grafit' },
  { id: 'stal', name: 'Stål' },
  { id: 'bla', name: 'Blå' },
];


export function emptyDraft(categoryId: string): ProductDraft {
  return {
    slug: '',
    name: '',
    tagline: '',
    description: '',
    category: categoryId as Product['category'],
    price: isQuoteOnlyProduct({ category: categoryId }) ? 0 : 299,
    material: 'pla',
    finish: 'Matt',
    printTimeHours: 6,
    productionEstimated: true,
    dimensions: { width: 100, depth: 100, height: 120 },
    weightGrams: 150,
    colors: ['Matt svart'],
    sizes: [],
    highlights: [],
    stock: 10,
    rating: 0,
    reviewCount: 0,
    featured: false,
    published: true,
    art: { shape: 'planter', tone: 'benvit' },
  };
}

interface Props {
  draft: ProductDraft;
  categories: Category[];
  /** Hämtas från katalogen, så nytillagda material dyker upp direkt. */
  materials: Material[];
  errors: Record<string, string>;
  saving: boolean;
  onChange: (patch: Partial<ProductDraft>) => void;
  onSave: () => void;
  onCancel: () => void;
}

/** Redigerar en lista med korta texter, t.ex. färger eller höjdpunkter. */
function ListEditor({
  label,
  values,
  placeholder,
  error,
  onChange,
}: {
  label: string;
  values: string[];
  placeholder: string;
  error?: string;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  function add() {
    const value = draft.trim();
    if (!value) return;
    onChange([...values, value]);
    setDraft('');
  }

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="chip-row">
        {values.map((value, index) => (
          <span className="chip" key={`${value}-${index}`}>
            {value}
            <button
              type="button"
              className="chip-remove"
              aria-label={`Ta bort ${value}`}
              onClick={() => onChange(values.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
        <input
          className="input"
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn-ghost" onClick={add}>
          Lägg till
        </button>
      </div>
      {error && <span className="error">{error}</span>}
    </div>
  );
}

export function ProductForm({
  draft,
  categories,
  materials,
  errors,
  saving,
  onChange,
  onSave,
  onCancel,
}: Props) {
  const sizes = draft.sizes ?? [];
  const quoteOnly = isQuoteOnlyProduct(draft);
  const imageInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState('');

  async function pickImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setImageError('');
    try {
      const image = await uploadProductImage(file).promise;
      onChange({ image });
    } catch (caught) {
      setImageError(caught instanceof ApiError ? caught.message : 'Bilden kunde inte laddas upp.');
    } finally {
      setUploading(false);
      if (imageInput.current) imageInput.current.value = '';
    }
  }

  async function pickVariantImage(file: File | undefined, color: string, size: string) {
    if (!file) return;
    setUploading(true); setImageError('');
    try {
      const image = await uploadProductImage(file).promise;
      const variants = (draft.variantImages ?? []).filter(variant => !(variant.color === color && (variant.size ?? '') === size));
      onChange({ variantImages: [...variants, { color, ...(size ? { size } : {}), image }] });
    } catch (caught) {
      setImageError(caught instanceof ApiError ? caught.message : 'Variantbilden kunde inte laddas upp.');
    } finally { setUploading(false); }
  }

  function setSize(index: number, patch: Partial<SizeOption>) {
    const next = sizes.map((size, i) => (i === index ? { ...size, ...patch } : size));
    onChange({ sizes: next });
  }

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (uploading || saving) return;
        onSave();
      }}
    >
      <div className="admin-form-grid">
        <div className="stack">
          <h3>Grunduppgifter</h3>
          <TextField
            label="Namn"
            name="produktnamn"
            value={draft.name}
            error={errors.name}
            onChange={(event) => onChange({ name: event.target.value })}
          />
          <TextField
            label="Webbadress"
            name="slug"
            value={draft.slug}
            error={errors.slug}
            hint="Lämnas tomt så härleds den ur namnet."
            onChange={(event) => onChange({ slug: event.target.value })}
          />
          <TextField
            label="Säljande rad"
            name="tagline"
            value={draft.tagline}
            error={errors.tagline}
            onChange={(event) => onChange({ tagline: event.target.value })}
          />
          <TextAreaField
            label="Beskrivning"
            name="beskrivning"
            value={draft.description}
            error={errors.description}
            onChange={(event) => onChange({ description: event.target.value })}
          />

          <div className="grid-2">
            <div className="field">
              <label htmlFor="kategori">Kategori</label>
              <select
                id="kategori"
                className="select"
                style={{ width: '100%' }}
                value={draft.category}
                onChange={(event) => {
                  const category = event.target.value as Product['category'];
                  onChange(isQuoteOnlyProduct({ category })
                    ? { category, price: 0, discountPercent: 0, saleReferencePrice: undefined }
                    : { category });
                }}
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.parentId ? `${categories.find(parent => parent.id === category.parentId)?.name ?? category.parentId} › ` : ""}{category.name}
                  </option>
                ))}
              </select>
              {errors.category && <span className="error">{errors.category}</span>}
            </div>
            <div className="field">
              <label htmlFor="material">Material</label>
              <select
                id="material"
                className="select"
                style={{ width: '100%' }}
                value={draft.material}
                onChange={(event) =>
                  onChange({ material: event.target.value as Product['material'] })
                }
              >
                {materials.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.name}
                  </option>
                ))}
              </select>
              {errors.material && <span className="error">{errors.material}</span>}
            </div>
          </div>

          <div className="grid-2">
            <TextField
              label={quoteOnly ? 'Fast pris (kr, valfritt)' : 'Pris (kr)'}
              name="pris"
              type="number"
              min={quoteOnly ? 0 : 1}
              max={100000}
              value={draft.price}
              error={errors.price}
              hint={quoteOnly ? 'Ange 0 för ”Pris på förfrågan”. Produkten beställs alltid via offert.' : undefined}
              onChange={(event) => onChange({ price: Number(event.target.value) })}
            />
            <TextField
              label="Ytfinish"
              name="finish"
              value={draft.finish}
              hint="Visas efter materialet, t.ex. ”PLA Silk”."
              onChange={(event) => onChange({ finish: event.target.value })}
            />
          </div>

          <ListEditor
            label="Färger"
            values={draft.colors}
            placeholder="t.ex. Matt svart"
            error={errors.colors}
            onChange={(colors) => onChange({ colors, variantImages: draft.variantImages?.filter(variant => colors.includes(variant.color)) })}
          />
          {!quoteOnly && <fieldset className="sale-admin-settings">
            <legend>Fyndhörnan</legend>
            <label className="checkbox"><input type="checkbox" checked={(draft.discountPercent ?? 0) > 0}
              onChange={event => onChange({ discountPercent: event.target.checked ? 20 : 0, saleReferencePrice: undefined })} />Visa produkten i Fyndhörnan</label>
            {(draft.discountPercent ?? 0) > 0 && <div className="stack" style={{ gap: 14, marginTop: 16 }}>
              <TextField label="Rabatt (%)" name="discountPercent" type="number" min={1} max={99} value={draft.discountPercent ?? 20} error={errors.discountPercent}
                onChange={event => onChange({ discountPercent: Number(event.target.value) })} />
              <TextField label="Tidigare lägsta pris (kr)" name="saleReferencePrice" type="number" min={1} max={draft.price} value={draft.saleReferencePrice ?? ''} error={errors.saleReferencePrice}
                hint="Ange det verifierade lägsta priset under de 30 dagarna före prissänkningen. Rabatten beräknas från detta pris. Samma procentsats gäller alla storlekar; kontrollera även deras tidigare priser."
                onChange={event => onChange({ saleReferencePrice: event.target.value ? Number(event.target.value) : undefined })} />
              {productPrice(draft).sale && <p className="notice">Fyndpris: <strong>{formatPrice(productPrice(draft).price)}</strong> inkl. moms.</p>}
            </div>}
          </fieldset>}
          <ListEditor
            label="Höjdpunkter"
            values={draft.highlights}
            placeholder="t.ex. Skarvfri yta"
            onChange={(highlights) => onChange({ highlights })}
          />
        </div>

        <div className="stack">
          <h3>Variantbilder</h3>
          {imageError && <p className="error" role="alert">{imageError}</p>}
          <p className="dim">Bilden följer kundens val av färg och storlek. Utan variantbild visas huvudbilden.</p>
          {draft.colors.flatMap(color => (sizes.length ? sizes : [{ id: '', name: 'Standard' }]).map(size => {
            const variant = draft.variantImages?.find(entry => entry.color === color && (entry.size ?? '') === size.id);
            const label = `${color}${size.id ? ` – ${size.name}` : ''}`;
            return <div key={JSON.stringify([color, size.id])} className="panel panel-tight stack">
              <strong>{label}</strong>
              {variant && <ResponsiveImage src={variant.image.url} alt={label} sizes="120px" loading="lazy" style={{ width: 120, borderRadius: 8 }} />}
              <label className="field">{variant ? 'Byt variantbild' : 'Ladda upp variantbild'}
                <input type="file" accept=".jpg,.jpeg,.png,.webp,.avif" disabled={uploading || saving} onChange={event => { void pickVariantImage(event.target.files?.[0], color, size.id); event.target.value = ''; }} />
              </label>
              {variant && <button type="button" className="btn-quiet" onClick={() => onChange({ variantImages: draft.variantImages?.filter(entry => entry !== variant) })}>Ta bort variantbild</button>}
            </div>;
          }))}
          {errors.variantImages && <p className="error">{errors.variantImages}</p>}
          {Object.entries(errors).filter(([key]) => key.startsWith('variantImages.')).map(([key, message]) => <p key={key} className="error">{message}</p>)}
          <h3>Huvudbild</h3>
          {draft.image ? (
            <div className="admin-image-preview">
              <ResponsiveImage src={draft.image.url} alt="" sizes="400px" />
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: '0.9rem' }}>
                  {draft.image.fileName}
                </strong>
                <span className="dim" style={{ fontSize: '0.82rem' }}>
                  Visas i stället för den ritade illustrationen.
                </span>
              </span>
              <button
                type="button"
                className="btn-quiet"
                onClick={() => onChange({ image: undefined })}
              >
                Ta bort
              </button>
            </div>
          ) : (
            <>
              <div className="admin-art-preview">
                <ProductArt shape={draft.art.shape} tone={draft.art.tone} title="Förhandsvisning" />
              </div>
              <input
                ref={imageInput}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.avif"
                hidden
                onChange={(event) => void pickImage(event.target.files?.[0])}
              />
              <div className="row">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={uploading}
                  onClick={() => imageInput.current?.click()}
                >
                  {uploading ? 'Laddar upp…' : 'Ladda upp foto'}
                </button>
                <span className="field-hint">
                  Utan foto ritas illustrationen nedan. JPG, PNG, WEBP eller AVIF, max 8 MB.
                </span>
              </div>
            </>
          )}
          <div className="grid-2">
            <div className="field">
              <label htmlFor="form">Form</label>
              <select
                id="form"
                className="select"
                style={{ width: '100%' }}
                value={draft.art.shape}
                onChange={(event) =>
                  onChange({ art: { ...draft.art, shape: event.target.value as ArtShape } })
                }
              >
                {SHAPES.map((shape) => (
                  <option key={shape.id} value={shape.id}>
                    {shape.name}
                  </option>
                ))}
              </select>
              {errors['art.shape'] && <span className="error">{errors['art.shape']}</span>}
            </div>
            <div className="field">
              <label htmlFor="yta">Yta</label>
              <select
                id="yta"
                className="select"
                style={{ width: '100%' }}
                value={draft.art.tone}
                onChange={(event) =>
                  onChange({ art: { ...draft.art, tone: event.target.value as ArtTone } })
                }
              >
                {TONES.map((tone) => (
                  <option key={tone.id} value={tone.id}>
                    {tone.name}
                  </option>
                ))}
              </select>
              {errors['art.tone'] && <span className="error">{errors['art.tone']}</span>}
            </div>
          </div>

          <h3 style={{ marginTop: 10 }}>Specifikation</h3>
          <label className="checkbox"><input type="checkbox" checked={draft.specificationsPending === true} onChange={event => onChange({ specificationsPending: event.target.checked })} /><span>Produktionsuppgifter saknas (tillåt 0 för okända värden)</span></label>
          <label className="checkbox"><input type="checkbox" checked={draft.productionEstimated === true} onChange={event => onChange({ productionEstimated: event.target.checked })} /><span>Vikt och printtid är preliminära uppskattningar</span></label>
          <TextField label="Förklaring till vikt och printtid" name="productionNote" value={draft.productionNote ?? ''} onChange={event => onChange({ productionNote: event.target.value })} />
          <label className="checkbox"><input type="checkbox" checked={draft.dimensionsEstimated === true} onChange={event => onChange({ dimensionsEstimated: event.target.checked })} /><span>Preliminära designmått</span></label>
          <TextField label="Förklaring till måtten" name="dimensionsNote" value={draft.dimensionsNote ?? ''} onChange={event => onChange({ dimensionsNote: event.target.value })} hint="Till exempel: mått per kula; upphängningsband ingår inte i måttet." />
          {draft.specificationsPending && <p className="notice">Produktionsuppgifter saknas ännu. Fyll i mått, vikt och printtid när produkten är provprintad. Nollvärden visas som ”Fastställs inför produktion” i butiken.</p>}
          <div className="grid-3">
            <TextField
              label="Bredd (mm)"
              name="bredd"
              type="number"
              value={draft.dimensions.width}
              error={errors['dimensions.width']}
              onChange={(event) =>
                onChange({ dimensions: { ...draft.dimensions, width: Number(event.target.value) } })
              }
            />
            <TextField
              label="Djup (mm)"
              name="djup"
              type="number"
              value={draft.dimensions.depth}
              error={errors['dimensions.depth']}
              onChange={(event) =>
                onChange({ dimensions: { ...draft.dimensions, depth: Number(event.target.value) } })
              }
            />
            <TextField
              label="Höjd (mm)"
              name="hojd"
              type="number"
              value={draft.dimensions.height}
              error={errors['dimensions.height']}
              onChange={(event) =>
                onChange({ dimensions: { ...draft.dimensions, height: Number(event.target.value) } })
              }
            />
          </div>
          <div className="grid-3">
            <TextField
              label="Vikt (g)"
              name="vikt"
              type="number"
              value={draft.weightGrams}
              error={errors.weightGrams}
              onChange={(event) => onChange({ weightGrams: Number(event.target.value) })}
            />
            <TextField
              label="Printtid (h)"
              name="printtid"
              type="number"
              step="0.5"
              value={draft.printTimeHours}
              error={errors.printTimeHours}
              onChange={(event) => onChange({ printTimeHours: Number(event.target.value) })}
            />
            <TextField
              label="Lager (st)"
              name="lager"
              type="number"
              min={0}
              value={draft.stock}
              error={errors.stock}
              onChange={(event) => onChange({ stock: Number(event.target.value) })}
            />
          </div>

          <h3 style={{ marginTop: 10 }}>Storlekar</h3>
          <TextField label="Rubrik för produktval" name="optionLabel" value={draft.optionLabel ?? 'Storlek'} onChange={event => onChange({ optionLabel: event.target.value })} hint="Till exempel Storlek eller Utförande." />
          <p className="field-hint" style={{ marginTop: -6 }}>
            Lämna tomt om produkten bara finns i en storlek.{!quoteOnly && ' Pristillägget läggs på grundpriset.'}
          </p>
          {sizes.map((size, index) => (
            <div className="size-row" key={index}>
              <input
                className="input"
                placeholder="Namn, t.ex. Stor"
                value={size.name}
                onChange={(event) => setSize(index, { name: event.target.value })}
              />
              {!quoteOnly && <>
                <input
                  className="input"
                  type="number"
                  placeholder="± kr"
                  value={size.priceDelta}
                  onChange={(event) => setSize(index, { priceDelta: Number(event.target.value) })}
                />
                <span className="dim" style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                  {formatPrice(productPrice(draft, size.priceDelta || 0).price)}
                </span>
              </>}
              <button
                type="button"
                className="btn-quiet"
                onClick={() => onChange({ sizes: sizes.filter((_, i) => i !== index), variantImages: draft.variantImages?.filter(variant => variant.size !== size.id) })}
              >
                Ta bort
              </button>
              <div className="grid-3" style={{ gridColumn: '1 / -1' }}>
                {(['width', 'depth', 'height'] as const).map((axis, dimensionIndex) => <TextField key={axis} label={`${['Bredd', 'Djup', 'Höjd'][dimensionIndex]} för ${size.name || 'storleken'} (mm)`} name={`size-${index}-${axis}`} type="number" min={1} value={size.dimensions?.[axis] ?? ''} placeholder={String(draft.dimensions[axis])} onChange={event => setSize(index, { dimensions: { ...(size.dimensions ?? draft.dimensions), [axis]: Number(event.target.value) } })} />)}
              </div>
              <div className="grid-2" style={{ gridColumn: '1 / -1' }}>
                <TextField label={`Vikt för ${size.name || 'storleken'} (g)`} name={`size-${index}-weight`} type="number" min={1} value={size.weightGrams ?? ''} placeholder={String(draft.weightGrams)} onChange={event => setSize(index, { weightGrams: event.target.value === '' ? undefined : Number(event.target.value) })} />
                <TextField label={`Printtid för ${size.name || 'storleken'} (h)`} name={`size-${index}-time`} type="number" min={0.5} step="0.5" value={size.printTimeHours ?? ''} placeholder={String(draft.printTimeHours)} onChange={event => setSize(index, { printTimeHours: event.target.value === '' ? undefined : Number(event.target.value) })} />
              </div>
            </div>
          ))}
          {Object.keys(errors)
            .filter((key) => key.startsWith('sizes.'))
            .map((key) => (
              <span className="error" key={key}>
                {errors[key]}
              </span>
            ))}
          <button
            type="button"
            className="btn btn-ghost"
            style={{ justifySelf: 'start' }}
            onClick={() => onChange({ sizes: [...sizes, { id: '', name: '', priceDelta: 0 }] })}
          >
            Lägg till storlek
          </button>

          <h3 style={{ marginTop: 10 }}>Synlighet</h3>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={draft.published !== false}
              onChange={(event) => onChange({ published: event.target.checked })}
            />
            <span>
              <strong>Publicerad</strong>
              <span>Opublicerade produkter syns bara här i panelen.</span>
            </span>
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={draft.featured}
              onChange={(event) => onChange({ featured: event.target.checked })}
            />
            <span>
              <strong>Utvald</strong>
              <span>Kan lyftas fram bland de populära på startsidan.</span>
            </span>
          </label>
        </div>
      </div>

      <div className="row" style={{ marginTop: 22 }}>
        <button type="submit" className="btn btn-lg" disabled={saving || uploading}>
          {saving ? 'Sparar…' : 'Spara produkt'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>
          Avbryt
        </button>
      </div>
    </form>
  );
}
