import { Link } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { StatsRow } from '../components/StatsRow';

const faq = [
  {
    q: 'Hur lång tid tar en beställning?',
    a: 'Lagerförda produkter packas och skickas normalt inom 1–3 arbetsdagar. För beställningsvaror och egna printjobb bekräftas leveranstiden före produktion; den beror på bland annat storlek, efterarbete och kö. Spårbar PostNord-frakt tar normalt 1–4 vardagar inom Sverige efter avsändning, beroende på frakttjänst och postnummer. Helger och avvikelser kan påverka.',
  },
  {
    q: 'Vilka filformat kan jag skicka in?',
    a: 'STL, OBJ och 3MF går rakt in i produktionen. Skickar du STEP eller F3D konverterar vi åt dig. Filen får vara upp till 100 MB – har du något större hör av dig så ordnar vi en överföring.',
  },
  {
    q: 'Jag har ingen 3D-modell, bara en idé. Går det ändå?',
    a: 'Ja. Beskriv vad du vill ha i beställningsformuläret, gärna med mått och en skiss eller ett foto. Vi återkommer med ett ritförslag och ett pris för modelleringen innan vi börjar printa.',
  },
  {
    q: 'Hur räknas priset ut?',
    a: 'Priset för egen print baseras på printtiden, med en startavgift på 95 kr per order. Material ingår. Vi kontrollerar filen och bekräftar printtiden innan produktion. Ingenting läggs på i efterhand utan att du godkänt det.',
  },
  {
    q: 'Hur fungerar öppet köp, returer och byten?',
    a: 'Lagervaror har 30 dagars öppet köp i obruten förpackning. Vi erbjuder också byten. Mejla support@formlabb.se med ditt ordernummer, så hjälper vi dig och skickar en kostnadsfri returetikett vid både öppet köp och byte. Öppet köp gäller inte produkter som printats specifikt efter din fil eller dina mått.',
  },
  {
    q: 'Vad händer om en produkt är defekt eller går sönder?',
    a: 'Vi ersätter produkter som är defekta eller trasiga vid leverans. Om en produkt går sönder inom 30 dagar från att du tog emot den ersätter vi den utan kostnad. Mejla support@formlabb.se med ditt ordernummer, så hjälper vi dig. Din reklamationsrätt enligt konsumentköplagen gäller också.',
  },
  {
    q: 'Är materialen säkra för mat?',
    a: 'PETG-produkterna i kökskategorin printas med livsmedelsgodkänt filament och stålmunstycke. Tänk ändå på att lagerlinjerna kan samla bakterier – handdiska hellre än maskindiska när det gäller ytor som möter mat direkt.',
  },
];

export function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="Om Formlabb"
        title="Åtta maskiner, en verkstad, inga mellanhänder"
        text="Formlabb började som två printare i ett källarförråd på Hisingen och är i dag en verkstad i Göteborg med åtta maskiner igång."
      />

      <section className="section">
        <div className="container receipt">
          <p className="muted">
            Vi ritar våra egna produkter, printar dem i små serier och tar samtidigt emot
            kunduppdrag – från en enda reservdel till serier på hundratals delar. Allt spillmaterial
            mals ned och blir nytt filament, och vi skickar i papper i stället för plast. Det gör
            inte oss klimatneutrala, men det gör skillnaden mätbar.
          </p>

          <div style={{ margin: '32px 0' }}>
            <StatsRow />
          </div>

          <div className="panel" style={{ margin: '32px 0' }}>
            <div className="grid-2">
              <div>
                <h3>Frakt</h3>
                <p className="muted" style={{ fontSize: '0.93rem', marginBottom: 0 }}>
                  59 kr spårbart med PostNord, fritt över 699 kr. Vi packar i returkartong så att en
                  eventuell retur inte kräver nytt emballage.
                </p>
              </div>
              <div>
                <h3>Kontakt</h3>
                <p className="muted" style={{ fontSize: '0.93rem', marginBottom: 0 }}>
                  <a href="mailto:support@formlabb.se">support@formlabb.se</a>
                  <br />
                  Ebbe Lieberathsgatan 25, 412 83 Göteborg
                </p>
              </div>
            </div>
          </div>

          <div className="panel" style={{ margin: '32px 0' }}>
            <h2>Ångerrätt vid köp på nätet</h2>
            <p>Du har normalt 14 dagars lagstadgad ångerrätt från att du tog emot varan. Den gäller separat från vårt frivilliga öppna köp.</p>
            <Link className="btn btn-ghost" to="/angra-kop">Ångra köp</Link>
          </div>
          <h2>Vanliga frågor</h2>
          <div style={{ marginTop: 12 }}>
            {faq.map((entry) => (
              <details className="faq" key={entry.q}>
                <summary>{entry.q}</summary>
                <p>{entry.a}</p>
              </details>
            ))}
          </div>

          <div className="panel center" style={{ marginTop: 40 }}>
            <h3>Har du en fil som väntar?</h3>
            <p className="muted">Räkna ut vad den kostar att printa – det tar tjugo sekunder.</p>
            <Link className="btn btn-lg" to="/egen-print">
              Beställ egen print
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
