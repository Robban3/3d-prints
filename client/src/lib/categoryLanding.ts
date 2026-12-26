import type { Category } from '../types';
import { christmasCategory, christmasDescription, christmasIntro, christmasPath, christmasTitle } from './christmas';

interface LandingCopy {
  title: string;
  description: string;
  intro: string;
  color: string;
  dark?: boolean;
  aspect?: '3:2';
}

const landings: Record<string, LandingCopy> = {
  inredning: {
    title: '3D-printad heminredning, vaser & krukor | Formlabb',
    description: 'Upptäck designade vaser, växtkrukor och personliga inredningsdetaljer, 3D-printade av Formlabb i Göteborg.',
    intro: 'Ge ditt hem en personlig prägel med formgivna vaser, krukor och inredningsdetaljer från vår verkstad.',
    color: '#f6efe6',
  },
  kontor: {
    title: '3D-printade skrivbordstillbehör & kontorsförvaring | Formlabb',
    description: 'Skapa ordning på skrivbordet med hörlursställ, pennställ, kabelhållare och organisering från Formlabb.',
    intro: 'Smarta hållare och genomtänkt förvaring som ger arbetsytan mer plats och personlighet.',
    color: '#f2f3ee',
  },
  kok: {
    title: '3D-printat till kök & servering | Formlabb',
    description: 'Hitta kaffedripp, kryddställ och designade serveringstillbehör. Läs respektive produkts material och användningsområde.',
    intro: 'Praktiska detaljer för köket och formgivna tillbehör till dukningen. Läs produktinformationen för material och användning.',
    color: '#f3e8d7',
  },
  prylar: {
    title: '3D-printade prylar, drakar & spelaccessoarer | Formlabb',
    description: 'Upptäck ledade flexidrakar, tärningstorn och fidgetprylar med egen karaktär från Formlabb.',
    intro: 'Lekfull design för skrivbordet, spelkvällen och samlingen. Hitta din nästa favorit.',
    color: '#fff2e6',
  },
  tillbehor: {
    title: '3D-printade tillbehör, krokar & hållare | Formlabb',
    description: 'Praktiska väggkrokar, mobilställ och smarta förvaringslösningar i ett personligt formspråk.',
    intro: 'Hållare och förvaringsdetaljer som gör vardagen lite enklare, utan att tumma på formen.',
    color: '#f1f3e9',
  },
  julkollektionen: {
    title: christmasTitle,
    description: christmasDescription,
    intro: christmasIntro,
    color: '#244538',
    dark: true,
  },
  halloween: {
    title: '3D-printat halloweenpynt & höstdekoration | Formlabb',
    description: 'Upptäck 3D-printade pumpor, spöken och skulptural halloweendekor med personlig karaktär.',
    intro: 'Lite kusligare. Mycket mer du. Hitta dekorationerna till höstens mest fantasifulla högtid.',
    color: '#47281f',
    dark: true,
  },
  'bar-restaurang': {
    title: '3D-printad bar- & restauranginredning | Formlabb',
    description: 'Dekorativa flaskhållare och skräddarsydda detaljer för barer, restauranger och festmiljöer.',
    intro: 'Personliga detaljer till servering och barmiljöer – från flaskhållare till skräddarsydd design.',
    color: '#ead6c2',
  },
  badrum: {
    title: '3D-printad badrumsförvaring & tandborsthållare | Formlabb',
    description: 'Upptäck smarta detaljer för att skapa ordning i badrummet, som tandborsthållare från Formlabb.',
    intro: 'Genomtänkt förvaring och praktiska hållare som skapar plats i badrummet.',
    color: '#f3f2e7',
  },
  klickers: {
    title: '3D-printade klickers & taktila fidgetprylar | Formlabb',
    description: 'Kategorin för klickers och taktila fidgetprylar. Kontakta Formlabb för en egen design om du inte hittar det du söker.',
    intro: 'En kategori för taktila, lekfulla klickers och fidgetprylar. Kontakta oss gärna om du har en egen idé.',
    color: '#f5f0e5',
  },
  skyltar: {
    title: 'Personliga 3D-printade skyltar | Formlabb',
    description: 'Utforska namnskyltar och övriga skyltar och designa din egen personliga skylt hos Formlabb.',
    intro: 'En skylt med ditt namn, budskap eller en egen idé. Utforska våra skyltar eller designa din egen.',
    color: '#f3eddf',
    aspect: '3:2',
  },
  'namnbrickor-skyltar': {
    title: 'Personliga 3D-printade namnskyltar & namnbrickor | Formlabb',
    description: 'Skräddarsydda namnskyltar och namnbrickor i olika stilar. Designa en personlig namnskylt hos Formlabb.',
    intro: 'Sätt ditt namn på en personlig namnskylt. Välj en stil eller designa en egen.',
    color: '#f3eddf',
    aspect: '3:2',
  },
  'ovriga-skyltar': {
    title: 'Övriga personliga skyltar – 3D-print | Formlabb',
    description: 'Skyltar med personliga budskap för hem, fest och verksamhet. Designa din egen skylt hos Formlabb.',
    intro: 'En skylt för ditt eget budskap, från hemmet till verksamheten. Designa din skylt eller beskriv din idé.',
    color: '#f3eddf',
    aspect: '3:2',
  },
  lampor: {
    title: '3D-printade lampor & dekorativ belysning | Formlabb',
    description: 'Dekorativ belysning och 3D-printade lampor med skulpturala former och ett personligt uttryck.',
    intro: 'Ge rummet stämning med dekorativ belysning och personliga former.',
    color: '#f3e0cb',
  },
  snusdosor: {
    title: 'Dekorativa 3D-printade dosor & snusetuin | Formlabb',
    description: 'Upptäck tomma dekorativa dosor och etuier i olika designuttryck, från pastellfärgade djur till mörkare motiv.',
    intro: 'Personliga, tomma dosor och etuier i en mängd designuttryck. Läs produktinformationen för mått och passform.',
    color: '#f6efe4',
  },
  specialbestallningar: {
    title: 'Specialbeställda 3D-printade produkter & projekt | Formlabb',
    description: 'Från idé till skräddarsydd produkt. Se exempel på specialbeställningar och begär offert på ditt eget 3D-printprojekt.',
    intro: 'Din idé, vår verkstad. Utforska exempel på specialbeställningar och få ett prisförslag på ditt eget projekt.',
    color: '#f3ecde',
  },
  nyar: {
    title: 'Nyårsdekorationer & festdukning 2027 | Formlabb',
    description: 'Exklusiva designdetaljer för nyårsdukning, fest och personliga presenter. Pris och leveranstid bekräftas inför produktion.',
    intro: 'Fira in 2027 med eleganta dukningsdetaljer och personliga dekorationer. Leveranstid bekräftas inför produktion.',
    color: '#eed4c2',
    aspect: '3:2',
  },
};

export function categoryPath(id: string) {
  return id === 'alla' ? '/produkter' : id === christmasCategory ? christmasPath : '/kategori/' + encodeURIComponent(id);
}

export function categoryLanding(category: Category) {
  const copy = landings[category.id];
  return copy
    ? { ...copy, image: '/images/categories/' + (['skyltar', 'namnbrickor-skyltar', 'ovriga-skyltar'].includes(category.id) ? 'skyltar-v2' : category.id === 'klickers' ? 'klickers-v2' : category.id) + '.webp' }
    : { title: category.name + ' – 3D-printat | Formlabb', description: category.description || 'Upptäck 3D-printade produkter från Formlabbs verkstad.', intro: category.description, color: '#f6efe6', dark: false, aspect: undefined, image: undefined };
}
