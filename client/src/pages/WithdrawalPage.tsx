import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { submitWithdrawal } from '../lib/api';
import type { WithdrawalReceipt } from '../lib/api';

const guide = 'https://publikationer.konsumentverket.se/mallar-och-blanketter/angerblankett';

const focusHeading = (element: HTMLHeadingElement | null) => element?.focus();

export function WithdrawalPage() {
  const [values, setValues] = useState({ name: '', orderReference: '', email: '', items: '' });
  const [partial, setPartial] = useState(false);
  const [step, setStep] = useState<'details' | 'confirm' | 'done'>('details');
  const [receipt, setReceipt] = useState<WithdrawalReceipt>();
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const submitLock = useRef(false);
  const requestId = useRef<string | null>(null);
  const scope = partial ? values.items.trim() : 'Alla varor i beställningen';

  function update(field: keyof typeof values, value: string) {
    requestId.current = null;
    setValues(current => ({ ...current, [field]: value }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 'details') {
      if (!values.name.trim() || !values.orderReference.trim() || (partial && !scope)) {
        setError('Fyll i namn, orderreferens och vilka varor det gäller.');
        return;
      }
      setError('');
      setStep('confirm');
      return;
    }
    if (step !== 'confirm' || submitLock.current) return;
    submitLock.current = true;
    setSending(true);
    setError('');
    try {
      requestId.current ??= crypto.randomUUID();
      const { name, orderReference, email } = values;
      const result = await submitWithdrawal({ id: requestId.current, name, orderReference, email, scope, confirm: true });
      setReceipt(result);
      setStep('done');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Kunde inte bekräfta att meddelandet kom fram.');
    } finally {
      submitLock.current = false;
      setSending(false);
    }
  }

  function download() {
    if (!receipt) return;
    const url = URL.createObjectURL(new Blob([receipt.receipt], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `formlabb-mottagningsbevis-${receipt.id}.txt`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <>
    <PageHeader title="Ångra köp" text="Använd formuläret för att meddela att du vill ångra ett köp på Formlabb.se." />
    <section className="section">
      <div className="container receipt stack">
        {receipt ? <div className="panel stack">
          <h2 tabIndex={-1} ref={focusHeading}>Vi har tagit emot ditt ångermeddelande</h2>
          <p role="status">{receipt.emailed ? `Ett mottagningsbevis har skickats till ${values.email}.` :
            'Vi kunde inte bekräfta att mejlet skickades just nu. Du kan spara mottagningsbeviset här.'}</p>
          <p>Mottaget den {new Intl.DateTimeFormat('sv-SE', {
            dateStyle: 'long', timeStyle: 'medium', timeZone: 'Europe/Stockholm',
          }).format(new Date(receipt.receivedAt))} (svensk tid).</p>
          <p>Referens: <strong>{receipt.id}</strong></p>
          <p>Mottagningsbeviset är inte ett besked om återbetalning. Vi återkommer om nästa steg.</p>
          <button type="button" className="btn btn-ghost" onClick={download}>Spara mottagningsbevis</button>
        </div> : <form className="panel stack" onSubmit={submit}>
          {step === 'details' ? <>
            <h2>Dina uppgifter</h2>
            <label className="field">Namn<input required autoComplete="name" maxLength={120} value={values.name} onChange={event => update('name', event.target.value)} /></label>
            <label className="field">Ordernummer eller annan orderreferens<input required maxLength={120} value={values.orderReference} onChange={event => update('orderReference', event.target.value)} /></label>
            <label className="field">E-post för mottagningsbevis<input required type="email" autoComplete="email" maxLength={254} value={values.email} onChange={event => update('email', event.target.value)} /></label>
            <label className="field">Vad vill du ångra?
              <select value={partial ? 'part' : 'all'} onChange={event => { requestId.current = null; setPartial(event.target.value === 'part'); }}>
                <option value="all">Hela beställningen</option>
                <option value="part">Vissa varor i beställningen</option>
              </select>
            </label>
            {partial && <label className="field">Vilka varor och antal?<input required maxLength={300} value={values.items} onChange={event => update('items', event.target.value)} /></label>}
            <button type="submit" className="btn">Granska uppgifterna</button>
          </> : <>
            <h2 tabIndex={-1} ref={focusHeading}>Bekräfta att du vill ångra köpet</h2>
            <dl style={{ overflowWrap: 'anywhere' }}>
              <dt>Namn</dt><dd>{values.name}</dd>
              <dt>Orderreferens</dt><dd>{values.orderReference}</dd>
              <dt>Gäller</dt><dd>{scope}</dd>
              <dt>Mottagningsbevis skickas till</dt><dd>{values.email}</dd>
            </dl>
            <div className="row">
              <button type="button" className="btn btn-ghost" disabled={sending} onClick={() => { setError(''); setStep('details'); }}>Ändra uppgifter</button>
              <button type="submit" className="btn" disabled={sending}>{sending ? 'Skickar…' : 'Bekräfta och skicka ångermeddelande'}</button>
            </div>
          </>}
          {error && <p className="notice notice-error" role="alert">{error} Du kan också mejla <a href="mailto:support@formlabb.se">support@formlabb.se</a>.</p>}
        </form>}
        <div className="panel">
          <h2>Om ångerrätt</h2>
          <p>Vid köp på nätet har du som konsument normalt 14 dagars ångerrätt från det att du tog emot varan. Undantag kan gälla för varor som tillverkats enligt dina egna anvisningar eller fått tydlig personlig prägel.</p>
          <p>Du kan även meddela oss på <a href="mailto:support@formlabb.se">support@formlabb.se</a> eller använda <a href={guide}>Konsumentverkets ångerblankett</a>. För frivilligt öppet köp, byten och reklamationer, se <Link to="/om-oss">Frakt, retur och FAQ</Link>.</p>
          <p>Läs hur dina uppgifter används i vår <Link to="/integritet">integritetspolicy</Link>.</p>
        </div>
      </div>
    </section>
  </>;
}
