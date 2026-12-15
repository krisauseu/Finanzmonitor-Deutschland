export type Figure = { name: string; value: number };
export type Balance = { TR: number; TE: number; B9: number };
export type Sector = 'S1311' | 'S1312' | 'S1313' | 'S1314';
export interface National extends Balance {
  year: number;
  flags: string;
  D1PAY: number;
  D2REC: number;
  D5REC: number;
  D61REC: number;
  D91REC: number;
  D41PAY: number;
  D62PAY: number;
  D632PAY: number;
  P2: number;
  P5: number;
  sectors: Record<Sector, Balance>;
}
export type Debt = { period: string; flags: string; GD: number; F2: number; F3: number; F4: number };
export type TaxSeries = { month: number; previous: number; ytd: number; previousYtd: number };
export type TaxPoint = TaxSeries & { name: string };
export type Region = { id: string; name: string; perHead: number; amount: number };
export interface Budget {
  expenses: number;
  income: number;
  balance: number;
  taxes: number;
  interest: number;
  investments: number;
  defence: number;
  tasks: Figure[];
}
export type SocialFlows = {
  sources: Record<string, number>;
  functions: Record<string, number>;
  funding: number;
};
export interface Insurance extends SocialFlows {
  name: string;
  payments: number;
  insured: number;
  employers: number;
  subsidies: number;
}
export interface Social extends SocialFlows {
  year: number;
  status: string;
  updated: string;
  total: number;
  insurance: number;
  systems: Insurance[];
}
export type Accounts = { year: number; income: number; expenses: number };
export type Ministry = {
  kind: 'actual' | 'target' | 'draft';
  year: number;
  total: number;
  plans: (Figure & { id: string })[];
};
export type DataModel = {
  national: National[];
  destatis: {
    year: number;
    income: number;
    expenses: number;
    balance: number;
    taxes: number;
    contributions: number;
  }[];
  functions: {
    year: number;
    total: number;
    flags: string;
    groups: (Figure & { code: string; items: (Figure & { code: string })[] })[];
  }[];
  quarterly: (Balance & { period: string; flags: string })[];
  debt: Debt[];
  economy: { year: number; deflator: number; gdp: number; flags: string }[];
  population: { year: number; people: number; flags: string }[];
  states: { date: string; total: Region; states: Region[] }[];
  taxes: { year: number; month: number; total: TaxSeries; types: TaxPoint[]; levels: TaxPoint[] };
  social: Social[];
  federal: { year: number; month: number; prior: Budget; budget: Budget; ytd: Budget; previousYtd: Budget };
  ministries: Ministry[];
  pension: Accounts & { pensions: number; contributions: number };
  health: Accounts & { quarter: number; services: number };
  care: Accounts & { services: number; contributions: number };
  labour: Accounts & { month: number; contributions: number };
};
export type SourceId = keyof DataModel;
export type Metadata = {
  title: string;
  publisher: string;
  dataset: string;
  period: string;
  status: string;
  method: string;
  updated: string | null;
  url: string;
  checked: string;
  success: string;
  error: string | null;
  files: { url: string; sha256: string }[];
  hash: string;
  firstSeen: string;
  schema: number;
};
export type Dataset = { [K in SourceId]: Metadata & { data: DataModel[K] } };
export type PageId =
  | 'ueberblick'
  | 'steuern'
  | 'ausgaben'
  | 'soziales'
  | 'bundeshaushalt'
  | 'schulden'
  | 'laender'
  | 'zeitreise'
  | 'quellen'
  | 'studio';
export const pages: Record<PageId, string> = {
  ueberblick: 'Überblick',
  steuern: 'Steuern',
  ausgaben: 'Ausgaben',
  bundeshaushalt: 'Bund',
  soziales: 'Soziales',
  schulden: 'Schulden',
  laender: 'Länder',
  zeitreise: 'Zeitreise',
  quellen: 'Quellen',
  studio: 'Studio',
};
export const ids: SourceId[] = [
  'national',
  'destatis',
  'quarterly',
  'functions',
  'economy',
  'population',
  'taxes',
  'social',
  'pension',
  'health',
  'care',
  'labour',
  'federal',
  'ministries',
  'debt',
  'states',
];
export const defaultDurations = {
  fluss: 180,
  steuern: 120,
  soziales: 120,
  bund: 120,
  schulden: 60,
  zeitreise: 120,
  laender: 90,
};
export type Scene = keyof typeof defaultDurations;
export const sceneList: Scene[] = ['fluss', 'steuern', 'soziales', 'bund', 'schulden', 'zeitreise'];
export const sceneTitles: Record<Scene, string> = {
  fluss: 'Geldkreislauf',
  steuern: 'Steuereinnahmen',
  soziales: 'Sozialversicherung',
  bund: 'Bundeshaushalt',
  schulden: 'Schulden & Zinsen',
  zeitreise: 'Zeitreise',
  laender: 'Länderkarte',
};
