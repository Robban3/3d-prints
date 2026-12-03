import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { TextAreaField, TextField } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { ApiError, sendQuoteInquiry } from '../lib/api';

const fileTypes = '.stl,.obj,.3mf,.step,.stp,.f3d';

export function QuoteInquiry() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const confirmation = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (sent) confirmation.current?.focus();
  }, [sent]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const data = new FormData(event.currentTarget);
    const model = data.get('model');
    setError('');
    setFields({});
    if (model instanceof File) {
      if (!model.name) data.delete('model');
      else if (!model.size || model.size > 8 * 1024 * 1024) {
        setFields({ model: 'Filen får inte vara tom eller större än 8 MB.' });
        return;
      }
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
                <TextField name="email" label="E-post" type="email" autoComplete="email" required maxLength={254} error={fields.email} />
                <TextAreaField
                  name="description"
                  label="Vad vill du ha hjälp med?"
                  placeholder="Beskriv delen och ange gärna ungefärliga mått, antal och hur den ska användas."
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={5}
                  error={fields.description}
                />
                <TextField
                  name="model"
                  type="file"
                  label="3D-fil (valfritt)"
                  accept={fileTypes}
                  hint="Högst 8 MB. Har du en större fil? Skicka förfrågan utan fil så kan vi komma överens om hur du skickar den."
                  error={fields.model}
                />
                <p className="dim">Vi använder dina uppgifter för att svara på förfrågan. <Link to="/integritet">Så hanterar vi personuppgifter.</Link></p>
                {error && <p className="notice notice-error" role="alert">{error}</p>}
                <button className="btn" type="submit" disabled={busy}>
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
