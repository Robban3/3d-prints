export type MaterialId = string;

export interface Material {
  id: MaterialId;
  name: string;
  /** Prisfaktor jämfört med PLA (1.0). */
  priceFactor: number;
  description: string;
  /** Egenskaper som visas i UI:t. */
  traits: string[];
}

export interface ProductVariantOption {
  id: string;
  name: string;
  /** Tillägg på grundpriset i kronor. */
  priceDelta: number;
  dimensions?: { width: number; depth: number; height: number };
  weightGrams?: number;
  printTimeHours?: number;
}

export interface Product {
  /** Server-assigned, immutable family identity and article numbers. */
  articleKey?: string;
  articleNumber?: string;
  articles?: ProductArticle[];
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: CategoryId;
  /** Grundpris i kronor inkl. moms. */
  price: number;
  discountPercent?: number;
  saleReferencePrice?: number;
  material: MaterialId;
  /** Ytfinish som visas tillsammans med materialet, t.ex. ”PLA Matt”. */
  finish: string;
  /** Ungefärlig printtid i timmar, används för leveransbesked. */
  printTimeHours: number;
  dimensions: { width: number; depth: number; height: number };
  weightGrams: number;
  colors: string[];
  sizes?: ProductVariantOption[];
  optionLabel?: string;
  highlights: string[];
  stock: number;
  rating: number;
  reviewCount: number;
  featured: boolean;
  /** Opublicerade produkter syns bara i adminpanelen. Saknas = publicerad. */
  published?: boolean;
  /** Konceptprodukter saknar ännu uppmätta produktionsuppgifter. */
  specificationsPending?: boolean;
  dimensionsEstimated?: boolean;
  dimensionsNote?: string;
  productionEstimated?: boolean;
  productionNote?: string;
  /** Nyckel till den genererade SVG-illustrationen, som används utan foto. */
  art: { shape: ArtShape; tone: ArtTone };
  /** Uppladdad produktbild. Visas i stället för den ritade illustrationen. */
  image?: { id: string; url: string; fileName: string };
  variantImages?: Array<{ color: string; size?: string; image: { id: string; url: string; fileName: string } }>;
  /** Optional additional product photos; the primary image remains the default. */
  galleryImages?: Array<{ label: string; id: string; url: string; fileName: string }>;
}

export type ArtShape =
  | 'planter'
  | 'headphoneStand'
  | 'organizer'
  | 'dragon'
  | 'moonLamp'
  | 'penHolder'
  | 'wallHook'
  | 'coffeeDripper'
  | 'diceTower'
  | 'phoneStand'
  | 'cableClip'
  | 'spiralVase'
  | 'nexoVase'
  | 'gearFidget'
  | 'spiceShelf';

/** Ytan produkten visas i – motsvarar hur den faktiskt printas. */
export type ArtTone = 'grafit' | 'benvit' | 'stal' | 'bla';

export type CategoryId = string;

export interface Category {
  id: CategoryId;
  name: string;
  description: string;
  /** Optional parent category; product category IDs remain stable. */
  parentId?: CategoryId;
}

export interface OrderLine {
  /** Order is manufactured on demand; no stock was reserved. */
  madeToOrder?: boolean;
  articleNumber?: string;
  productionSpecs?: { material: string; dimensions: { width: number; depth: number; height: number }; weightGrams: number; printTimeHours: number; estimated: boolean };
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  color: string;
  size?: string;
  personalization?: string;
}

export interface CustomerDetails {
  name: string;
  email: string;
  phone?: string;
  address: string;
  postalCode: string;
  city: string;
  note?: string;
}

export type OrderStatus = 'mottagen' | 'i_produktion' | 'skickad' | 'levererad' | 'avbruten';

export interface StatusEvent {
  status: OrderStatus;
  at: string;
  /** Fritext från verkstaden, t.ex. ett spårningsnummer. */
  note?: string;
}

export interface PaymentDetails {
  provider: 'klarna';
  /** Klarnas ordernummer, som kunden ser i Klarna-appen. Saknas i testläge. */
  reference?: string;
  status: 'auktoriserad' | 'avvaktar' | 'obetald';
  fraudStatus?: string;
  /** True när ingen skarp betalning sker (manuell eller sandbox). */
  test: boolean;
  sandbox?: boolean;
}

export interface Order {
  production?: ProductionPlan;
  id: string;
  type: 'shop';
  createdAt: string;
  status: OrderStatus;
  customer: CustomerDetails;
  lines: OrderLine[];
  shipping: number;
  subtotal: number;
  total: number;
  payment?: PaymentDetails;
  history: StatusEvent[];
}

export type PrintQuality = string;

export interface QualityLevel {
  id: PrintQuality;
  name: string;
  layerHeightMm: number;
  /** Faktor på maskintiden – finare lager tar längre tid. */
  timeFactor: number;
  description: string;
}

export interface CustomQuoteRequest {
  material: MaterialId;
  quality: PrintQuality;
  /** Modellens uppskattade volym i kubikcentimeter. */
  volumeCm3: number;
  /** Fyllnadsgrad i procent, 5-100. */
  infill: number;
  quantity: number;
  rush: boolean;
  postProcessing: boolean;
}

export interface QuoteBreakdown {
  materialCost: number;
  machineCost: number;
  setupFee: number;
  postProcessingCost: number;
  rushSurcharge: number;
  volumeDiscount: number;
  unitPrice: number;
  total: number;
  estimatedPrintHours: number;
  estimatedDeliveryDays: number;
}

export interface CustomOrder {
  articleNumber?: string;
  production?: ProductionPlan;
  id: string;
  type: 'custom';
  createdAt: string;
  status: OrderStatus;
  customer: CustomerDetails;
  request: CustomQuoteRequest;
  projectName: string;
  /** Id för den uppladdade modellfilen, om kunden bifogade en. */
  fileId?: string;
  fileName?: string;
  fileUrl?: string;
  fileSize?: number;
  description: string;
  quote: QuoteBreakdown;
  total: number;
  payment?: PaymentDetails;
  history: StatusEvent[];
}

export type AnyOrder = Order | CustomOrder;

export interface ProductArticle {
  articleNumber: string;
  color: string;
  size?: string;
}

export interface ProductionPlan {
  machine: string;
  plannedDate: string;
  dueDate: string;
  estimatedHours: number | null;
  notes: string;
  modelIds: string[];
  revision: number;
}
