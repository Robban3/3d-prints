import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { TextAreaField, TextField } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { ApiError, sendQuoteInquiry } from '../lib/api';
import './SignDesignerPage.css';

const shapes = [
  { id: 'rectangle', label: 'Rundad rektangel' },
  { id: 'oval', label: 'Oval' },
  { id: 'arch', label: 'Valv' },
  { id: 'hexagon', label: 'Sexkant' },
] as const;
const fonts = [
  { id: 'modern', label: 'Modern', family: 'Arial, sans-serif', weight: 700 },
  { id: 'classic', label: 'Klassisk', family: 'Georgia, serif', weight: 700 },
  { id: 'bold', label: 'Kraftig', family: 'Arial Black, Arial, sans-serif', weight: 900 },
] as const;
const mountings = [
  { id: 'desk', label: 'Bordsställ' },
  { id: 'wall', label: 'Väggmontering' },
  { id: 'clip', label: 'Clips / militärbricka' },
  { id: 'none', label: 'Utan fäste' },
] as const;
const palettes = [
  { label: 'Mässing', background: '#173c32', text: '#f5e3b2', frame: '#c7a46d' },
  { label: 'Klassisk', background: '#1e2326', text: '#ffffff', frame: '#b8bec4' },
  { label: 'Natur', background: '#f2eade', text: '#314b3e', frame: '#8b9b80' },
  { label: 'Hav', background: '#123d6a', text: '#ffffff', frame: '#83b9d1' },
  { label: 'Varm', background: '#75504b', text: '#fff4df', frame: '#d3ac75' },
] as const;
const dimensions = [
  { name: 'width', label: 'Bredd (mm)' },
  { name: 'height', label: 'Höjd (mm)' },
  { name: 'depth', label: 'Tjocklek (mm)' },
] as const;
const modelTypes = '.stl,.obj,.3mf,.step,.stp,.f3d';
const imageTypes = '.png,.jpg,.jpeg,image/png,image/jpeg';

type Shape = typeof shapes[number]['id'];
type Font = typeof fonts[number]['id'];
type Mount = typeof mountings[number]['id'];
type Dimension = typeof dimensions[number]['name'];
type ColorRole = 'background' | 'text' | 'frame';
type Values = Record<Dimension, string>;

function shapeOutline(shape: Shape, x: number, y: number, width: number, height: number) {
  if (shape === 'oval') {
    // Two half-ellipses create the actual selected outline.
    return `M ${x} ${y + height / 2} A ${width / 2} ${height / 2} 0 1 0 ${x + width} ${y + height / 2} A ${width / 2} ${height / 2} 0 1 0 ${x} ${y + height / 2} Z`;
  }
  if (shape === 'arch') {
    const rise = height * .42;
    return `M ${x} ${y + height} V ${y + rise} C ${x} ${y + rise * .28} ${x + width * .23} ${y} ${x + width / 2} ${y} C ${x + width * .77} ${y} ${x + width} ${y + rise * .28} ${x + width} ${y + rise} V ${y + height} Z`;
  }
  if (shape === 'hexagon') {
    const cut = Math.min(width * .18, height * .48);
    return `M ${x + cut} ${y} H ${x + width - cut} L ${x + width} ${y + height / 2} L ${x + width - cut} ${y + height} H ${x + cut} L ${x} ${y + height / 2} Z`;
  }
  const r = Math.min(width * .075, height * .14);
  return `M ${x + r} ${y} H ${x + width - r} Q ${x + width} ${y} ${x + width} ${y + r} V ${y + height - r} Q ${x + width} ${y + height} ${x + width - r} ${y + height} H ${x + r} Q ${x} ${y + height} ${x} ${y + height - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;
}

function validDimension(value: string) {
  return /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) && Number(value) >= .1 && Number(value) <= 100000;
}

function relativeLuminance(color: string) {
  const values = color.slice(1).match(/.{2}/g)?.map(value => {
    const c = parseInt(value, 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  }) ?? [0, 0, 0];
  return (values[0] ?? 0) * .2126 + (values[1] ?? 0) * .7152 + (values[2] ?? 0) * .0722;
}

interface PreviewProps {
  shape: Shape;
  font: Font;
  width: string;
  height: string;
  line1: string;
  line2: string;
  colors: Record<ColorRole, string>;
  hasFrame: boolean;
  logo: string;
}

function SignPreview({ shape, font, width, height, line1, line2, colors, hasFrame, logo }: PreviewProps) {
  const w = validDimension(width) ? Number(width) : 180;
  const h = validDimension(height) ? Number(height) : 75;
  // Fixed viewBox, actual width/height ratio. A placeholder ratio is used only
  // while a dimension is being edited and cannot yet be rendered.
  const scale = Math.min(570 / w, 270 / h);
  const pw = w * scale;
  const ph = h * scale;
  const x = (640 - pw) / 2;
  const y = (320 - ph) / 2;
  const stroke = Math.min(9, ph * .06, pw * .035);
  const outline = shapeOutline(shape, x, y, pw, ph);
  const textFont = fonts.find(option => option.id === font)!;
  const contentsWidth = pw * (shape === 'oval' ? .74 : shape === 'hexagon' ? .72 : .82);
  const centerY = y + ph * (shape === 'arch' ? .60 : .50);
  const logoSize = logo ? Math.min(contentsWidth * .25, ph * .39) : 0;
  const textWidth = contentsWidth - (logoSize ? logoSize + contentsWidth * .04 : 0);
  const textCenter = x + pw / 2 + (logoSize ? (logoSize + contentsWidth * .04) / 2 : 0);
  const first = line1.trim() || (!line2.trim() && !logo ? 'DIN SKYLT' : '');
  const second = line2.trim();
  const both = Boolean(first && second);
  const fitted = (value: string, limit: number) => Math.min(limit, textWidth / Math.max(1, [...value].length * .85));
  const size1 = fitted(first, ph * (both ? .29 : .44));
  const size2 = fitted(second, ph * (both ? .19 : .38));

  return (
    <svg data-testid="sign-preview" className="sign-preview-svg" viewBox="0 0 640 320" role="img"
      aria-label="Förhandsvisning av din skylt" focusable="false">
      <title>Din skylt – visuell förhandsvisning</title>
      <path d={outline} fill={colors.background} stroke={hasFrame ? colors.frame : colors.background} strokeWidth={hasFrame ? stroke : 0} strokeLinejoin="round" />
      {logo && <image data-testid="sign-logo" href={logo} x={x + pw / 2 - contentsWidth / 2} y={centerY - logoSize / 2} width={logoSize} height={logoSize} preserveAspectRatio="xMidYMid meet" />}
      <g fill={colors.text} fontFamily={textFont.family} fontWeight={textFont.weight} textAnchor="middle" dominantBaseline="central">
        {first && <text x={textCenter} y={centerY - (both ? ph * .14 : 0)} fontSize={size1}>{first}</text>}
        {second && <text x={textCenter} y={centerY + (both ? ph * .16 : 0)} fontSize={size2}>{second}</text>}
      </g>
    </svg>
  );
}

function fileError(file: File | null, kind: 'model' | 'photoFront') {
  if (!file) return '';
  const limit = kind === 'model' ? 8 : 4;
  if (!file.size || file.size > limit * 1024 * 1024) return `Filen får inte vara tom eller större än ${limit} MB.`;
  if (kind === 'model' && !/\.(stl|obj|3mf|step|stp|f3d)$/i.test(file.name)) return 'Välj STL, OBJ, 3MF, STEP, STP eller F3D.';
  if (kind === 'photoFront' && (!/\.(png|jpe?g)$/i.test(file.name) || (file.type && !['image/png', 'image/jpeg'].includes(file.type)))) return 'Välj en PNG- eller JPG-bild.';
  return '';
}

export function SignDesignerPage() {
  const [shape, setShape] = useState<Shape>('rectangle');
  const [font, setFont] = useState<Font>('modern');
  const [mount, setMount] = useState<Mount>('desk');
  const [size, setSize] = useState<Values>({ width: '180', height: '75', depth: '3' });
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [colors, setColors] = useState<Record<ColorRole, string>>({ background: palettes[0].background, text: palettes[0].text, frame: palettes[0].frame });
  const [hasFrame, setHasFrame] = useState(true);
  const [logo, setLogo] = useState<File | null>(null);
  const [logoUrl, setLogoUrl] = useState('');
  const [model, setModel] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const pending = useRef(false);
  const confirmation = useRef<HTMLHeadingElement>(null);
  const logoInput = useRef<HTMLInputElement | null>(null);
  const modelInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!logo || fileError(logo, 'photoFront')) { setLogoUrl(''); return; }
    const url = URL.createObjectURL(logo);
    setLogoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  useEffect(() => { if (sent) confirmation.current?.focus(); }, [sent]);

  function updateFile(kind: 'model' | 'photoFront', file: File | null) {
    (kind === 'model' ? setModel : setLogo)(file);
    setFields(current => ({ ...current, [kind]: fileError(file, kind) }));
  }

  const shapeLabel = shapes.find(option => option.id === shape)!.label;
  const fontLabel = fonts.find(option => option.id === font)!.label;
  const mountLabel = mountings.find(option => option.id === mount)!.label;
  const textLuminance = relativeLuminance(colors.text);
  const backgroundLuminance = relativeLuminance(colors.background);
  const lowContrast = (Math.max(textLuminance, backgroundLuminance) + .05) / (Math.min(textLuminance, backgroundLuminance) + .05) < 3;
  const dimensionsKnown = dimensions.every(({ name: field }) => validDimension(size[field]));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    setError('');
    const nextFields: Record<string, string> = {};
    for (const { name: field } of dimensions) if (!validDimension(size[field])) nextFields[field] = 'Ange ett mått mellan 0,1 och 100 000 mm.';
    for (const [field, file] of [['photoFront', logo], ['model', model]] as const) {
      const problem = fileError(file, field);
      if (problem) nextFields[field] = problem;
    }
    if (!line1.trim() && !line2.trim() && !logo && !model && !notes.trim()) nextFields.description = 'Lägg till text, en bild, en 3D-fil eller en beskrivning av skylten.';
    if (!name.trim()) nextFields.name = 'Ange ditt namn.';
    if (Object.keys(nextFields).length) {
      setFields(nextFields);
      setError('Kontrollera de markerade fälten innan du skickar förfrågan.');
      return;
    }
    setFields({});
    const description = [
      'Egen skylt – designverktyg (offertförfrågan)',
      `Form: ${shapeLabel}`,
      `Mått: ${size.width} × ${size.height} × ${size.depth} mm (bredd × höjd × tjocklek)`,
      `Text rad 1: ${line1.trim() || 'Ingen'}`,
      `Text rad 2: ${line2.trim() || 'Ingen'}`,
      `Typsnitt: ${fontLabel}`,
      `Bakgrundsfärg: ${colors.background}; textfärg: ${colors.text}; ram: ${hasFrame ? colors.frame : 'Ingen'}`,
      `Montering: ${mountLabel}`,
      `Logotyp/referensbild: ${logo ? 'Bifogad' : 'Ingen'}`,
      `Egen 3D-fil: ${model ? 'Bifogad' : 'Ingen'}`,
      `Övrigt: ${notes.trim() || 'Inget'}`,
    ].join('\n');
    const data = new FormData();
    data.set('name', name.trim());
    data.set('email', email.trim());
    data.set('description', description);
    for (const { name: field } of dimensions) data.set(field, size[field]);
    if (logo) data.set('photoFront', logo);
    if (model) data.set('model', model);
    pending.current = true;
    setBusy(true);
    try {
      await sendQuoteInquiry(data);
      setSent(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Förfrågan kunde inte skickas. Försök igen.');
      if (caught instanceof ApiError) setFields(caught.fields);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const fieldLabel = { background: 'Bakgrundsfärg', text: 'Textfärg', frame: 'Ramfärg' };
  return (
    <>
      <PageHeader eyebrow="Skyltdesign" title="Designa din egen skylt"
        text="Skapa ett personligt uttryck med form, text, färger och mått. Förhandsvisa direkt och skicka din idé till vår 3D-printverkstad i Göteborg." />
      <section className="section sign-designer">
        <div className="container">
          {sent ? (
            <div className="panel stack sign-success">
              <h2 tabIndex={-1} ref={confirmation}>Tack! Din skyltförfrågan är skickad.</h2>
              <p>Vi återkommer till din e-postadress med pris, leveranstid och eventuella frågor. Ingen beställning har lagts.</p>
              <Link className="btn btn-ghost" to="/produkter">Till produkterna</Link>
            </div>
          ) : (
            <form onSubmit={submit} className="sign-designer-form">
              <div className="sign-designer-grid">
                <aside className="sign-preview-panel panel" aria-label="Förhandsvisning">
                  <div className="sign-preview-heading"><span className="eyebrow">01 / Förhandsvisning</span><span className="sign-preview-live">Live</span></div>
                  <div className="sign-preview-stage">
                    <SignPreview shape={shape} font={font} width={size.width} height={size.height} colors={colors}
                      hasFrame={hasFrame} line1={line1} line2={line2} logo={logoUrl} />
                  </div>
                  <div className="sign-preview-caption">
                    <strong>{dimensionsKnown ? `${size.width} × ${size.height} × ${size.depth} mm` : 'Fyll i giltiga mått'}</strong>
                    <span>{mountLabel}</span>
                  </div>
                  {!line1.trim() && !line2.trim() && !logoUrl && <p className="sign-preview-note">Exempeltexten ersätts när du skriver.</p>}
                  <p className="sign-preview-note">Visuell skiss. Färger, detaljer och fäste kontrolleras inför tillverkning.</p>
                </aside>

                <div className="sign-design-controls panel">
                  <div className="sign-step-heading"><span className="eyebrow">02 / Utforma</span><h2>Din skylt</h2></div>
                  <fieldset className="sign-fieldset">
                    <legend>Välj form</legend>
                    <div className="sign-shape-grid">
                      {shapes.map(option => <button key={option.id} type="button" className="sign-choice sign-shape-choice"
                        aria-pressed={shape === option.id} onClick={() => setShape(option.id)}>
                        <svg viewBox="0 0 60 36" aria-hidden="true"><path d={shapeOutline(option.id, 4, 4, 52, 28)} fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
                        {option.label}
                      </button>)}
                    </div>
                  </fieldset>
                  <fieldset className="sign-fieldset">
                    <legend>Mått</legend>
                    <div className="sign-dimension-grid">
                      {dimensions.map(({ name: field, label }) => <TextField key={field} name={field} label={label}
                        type="number" inputMode="decimal" min={.1} max={100000} step="any" required showRequiredIndicator
                        value={size[field]} onChange={event => setSize(current => ({ ...current, [field]: event.target.value }))} error={fields[field]} />)}
                    </div>
                    <p className="field-hint">Skyltens yttermått. Tjockleken avser själva skylten, inte fästet.</p>
                    <div className="sign-size-presets">
                      {([
                        ['80 × 25 × 2 mm', '80', '25', '2'],
                        ['180 × 75 × 3 mm', '180', '75', '3'],
                        ['300 × 120 × 4 mm', '300', '120', '4'],
                      ] as const).map(([label, width, height, depth]) => <button type="button" className="sign-small-choice" key={label} onClick={() => setSize({ width, height, depth })}>{label}</button>)}
                    </div>
                  </fieldset>
                  <fieldset className="sign-fieldset">
                    <legend>Text och stil</legend>
                    <div className="stack" style={{ gap: 12 }}>
                      <TextField name="line1" label="Text rad 1" value={line1} maxLength={42} placeholder="T.ex. Familjen Andersson" onChange={event => setLine1(event.target.value)} />
                      <TextField name="line2" label="Text rad 2 (valfritt)" value={line2} maxLength={42} placeholder="T.ex. Välkomna!" onChange={event => setLine2(event.target.value)} />
                    </div>
                    <div className="sign-font-grid" aria-label="Typsnitt">
                      {fonts.map(option => <button type="button" className="sign-choice sign-font-choice" key={option.id} aria-pressed={font === option.id} onClick={() => setFont(option.id)}>
                        <span style={{ fontFamily: option.family, fontWeight: option.weight }}>Aa</span>{option.label}</button>)}
                    </div>
                  </fieldset>
                  <fieldset className="sign-fieldset">
                    <legend>Färger och ram</legend>
                    <div className="sign-palette-grid">
                      {palettes.map(option => <button className="sign-choice sign-palette-choice" type="button" key={option.label}
                        aria-label={`Färgtema ${option.label}`} aria-pressed={colors.background === option.background && colors.text === option.text && colors.frame === option.frame}
                        onClick={() => setColors({ background: option.background, text: option.text, frame: option.frame })}>
                        <span className="sign-palette-sample" style={{ backgroundColor: option.background, color: option.text, borderColor: option.frame }} aria-hidden="true">Aa</span>
                        {option.label}
                      </button>)}
                    </div>
                    <div className="sign-color-grid">
                      {(['background', 'text', 'frame'] as const).map(role => <label key={role} className="sign-color-field" htmlFor={`sign-color-${role}`}>
                        {fieldLabel[role]}<span className="sign-color-picker"><input id={`sign-color-${role}`} type="color" aria-label={fieldLabel[role]} value={colors[role]} disabled={role === 'frame' && !hasFrame}
                          onChange={event => setColors(current => ({ ...current, [role]: event.target.value }))} /><span aria-hidden="true">{colors[role].toUpperCase()}</span></span>
                      </label>)}
                    </div>
                    <label className="sign-toggle"><input type="checkbox" checked={hasFrame} onChange={event => setHasFrame(event.target.checked)} /> Visa färgad ram</label>
                    {lowContrast && <p className="notice" role="status">Texten och bakgrunden har liknande ljushet. Välj tydligare kontrast för bättre läsbarhet.</p>}
                  </fieldset>
                  <fieldset className="sign-fieldset">
                    <legend>Montering</legend>
                    <div className="sign-mount-grid">
                      {mountings.map(option => <button className="sign-choice" type="button" key={option.id} aria-pressed={mount === option.id} onClick={() => setMount(option.id)}>{option.label}</button>)}
                    </div>
                    <p className="field-hint">Vi kontrollerar passning och lämpligt fäste tillsammans med dig innan produktion.</p>
                  </fieldset>
                  <fieldset className="sign-fieldset">
                    <legend>Egna filer (valfritt)</legend>
                    <div className="field">
                      <label htmlFor="sign-logo">Logotyp eller referensbild</label>
                      <input ref={logoInput} id="sign-logo" type="file" accept={imageTypes}
                        aria-invalid={Boolean(fields.photoFront)} aria-describedby="logo-hint"
                        onChange={event => updateFile('photoFront', event.target.files?.[0] ?? null)} />
                      <p id="logo-hint" className="field-hint">PNG eller JPG, högst 4 MB. Bilden visas i skissen och bifogas till offerten. Den omvandlas inte automatiskt till 3D.</p>
                      {logo && <button className="sign-small-choice" type="button" onClick={() => { updateFile('photoFront', null); if (logoInput.current) logoInput.current.value = ''; }}>Ta bort bild</button>}
                      {fields.photoFront && <p className="field-error" role="alert">{fields.photoFront}</p>}
                    </div>
                    <div className="field">
                      <label htmlFor="sign-model">Egen 3D-fil</label>
                      <input ref={modelInput} id="sign-model" type="file" accept={modelTypes}
                        aria-invalid={Boolean(fields.model)} aria-describedby="model-hint"
                        onChange={event => updateFile('model', event.target.files?.[0] ?? null)} />
                      <p id="model-hint" className="field-hint">STL, OBJ, 3MF, STEP, STP eller F3D. Högst 8 MB. Vi granskar modellen inför offerten; filen visas inte i skissen.</p>
                      {model && <button className="sign-small-choice" type="button" onClick={() => { updateFile('model', null); if (modelInput.current) modelInput.current.value = ''; }}>Ta bort 3D-fil</button>}
                      {fields.model && <p className="field-error" role="alert">{fields.model}</p>}
                    </div>
                    <p className="field-hint">Större fil? Skicka förfrågan utan fil så kommer vi överens om hur du skickar den.</p>
                  </fieldset>
                </div>
              </div>

              <section className="panel sign-contact-panel" aria-labelledby="sign-contact-heading">
                <div className="sign-step-heading"><span className="eyebrow">03 / Din offert</span><h2 id="sign-contact-heading">Få ett prisförslag</h2>
                  <p>Vi går igenom designen, filerna och dina önskemål och återkommer med offert. Ingen beställning läggs nu.</p>
                </div>
                <div className="sign-contact-grid">
                  <TextField name="name" label="Namn" required showRequiredIndicator autoComplete="name" maxLength={120} value={name} onChange={event => setName(event.target.value)} error={fields.name} />
                  <TextField name="email" label="E-post" required showRequiredIndicator type="email" autoComplete="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} error={fields.email} />
                </div>
                <TextAreaField name="notes" label="Övriga önskemål (valfritt)" value={notes} onChange={event => setNotes(event.target.value)} maxLength={1000} rows={4}
                  placeholder="T.ex. antal, användning utomhus, material, önskat fäste eller annat du vill anpassa." error={fields.description} />
                <p className="dim">Vi använder dina uppgifter och bifogade filer för att svara på förfrågan. <Link to="/integritet">Så hanterar vi personuppgifter.</Link></p>
                {error && <p className="notice notice-error" role="alert">{error}</p>}
                <button className="btn" type="submit" disabled={busy}>{busy ? 'Skickar…' : 'Skicka förfrågan om skylten'}</button>
              </section>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
