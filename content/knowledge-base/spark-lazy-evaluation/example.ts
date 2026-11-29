/**
 * Dane przykładów rozdziału Knowledge Base „Transformations, Actions & Lazy Evaluation”.
 *
 * Rozdział prowadzi jeden przykład: dziewięć subskrypcji w pliku Parquet i pytanie o przychód z aktywnych
 * subskrypcji dla każdego wydawcy. To te same dziewięć wierszy, na których działają laby w labs/lazy_evaluation,
 * więc liczby z lokalnych testów (9, 18, 27 wierszy przez filtr, 3 kolumny z 4 w ReadSchema) opisują właśnie tę tabelę.
 *
 * Trzy rodzaje liczb, których nie wolno mieszać:
 *  - dane przykładu (subs) i to, co z nich wynika arytmetycznie (wynik zapytania): liczone tutaj, sprawdzane testem;
 *  - wyniki labów (lab.*): przepisane z docs/verified-facts.md, sekcja „Pomiary lokalne”. Zakres: PySpark 4.0.1
 *    i 4.3.0, local[3], ustawienia domyślne, klasyczny PySpark. Test porównuje je z wierszami tamtych tabel;
 *  - ilustracje (big, rowGroups): wartości wymyślone, tak podpisane w tekście.
 */

/* ---- kolejność części: jedno miejsce, z którego biorą się numery w odsyłaczach ---- */

export const ORDER = [
  'linijka-po-linijce',
  'transformacje-akcje',
  'przed-akcja',
  'plan-po-optymalizacji',
  'predicate-pushdown',
  'druga-akcja',
  'cache',
  'bledy',
  'joby',
  'w-praktyce'
] as const;
export type PartId = (typeof ORDER)[number];
/** Numer części w rozdziale, liczony od 1. */
export const part = (id: PartId): number => ORDER.indexOf(id) + 1;

/** Zakres lokalnych testów, powtarzany przy wynikach. */
export const ENV = 'PySpark 4.0.1 i 4.3.0, <code>local[3]</code>, ustawienia domyślne';

/* ---- tabela subskrypcji: te same wiersze co w labs/lazy_evaluation/lazy_lab.py ---- */

export interface SubRow {
  id: number;
  publisher: string;
  status: 'active' | 'cancelled';
  price: number;
}
export const subs: SubRow[] = [
  { id: 1, publisher: 'A', status: 'active', price: 9.99 },
  { id: 2, publisher: 'B', status: 'active', price: 4.99 },
  { id: 3, publisher: 'C', status: 'cancelled', price: 9.99 },
  { id: 4, publisher: 'B', status: 'active', price: 9.99 },
  { id: 5, publisher: 'C', status: 'active', price: 4.99 },
  { id: 6, publisher: 'A', status: 'cancelled', price: 9.99 },
  { id: 7, publisher: 'C', status: 'active', price: 9.99 },
  { id: 8, publisher: 'A', status: 'active', price: 4.99 },
  { id: 9, publisher: 'B', status: 'cancelled', price: 9.99 }
];
export const subsColumns = ['subscription_id', 'publisher_id', 'status', 'price'];
export const subsCells = (rows: SubRow[] = subs): string[][] => rows.map(r => [String(r.id), r.publisher, r.status, r.price.toFixed(2)]);
export const activeSubs = subs.filter(r => r.status === 'active');

/** Wynik zapytania z rozdziału: liczba aktywnych subskrypcji i suma cen dla każdego wydawcy. */
export const perPublisher = [...new Set(subs.map(r => r.publisher))].sort().map(publisher => {
  const rows = activeSubs.filter(r => r.publisher === publisher);
  return { publisher, subs: rows.length, mrr: rows.reduce((n, r) => n + r.price, 0).toFixed(2) };
});
/** Kolumny, których zapytanie potrzebuje: indeksy w subsColumns. */
export const neededColumns = [1, 2, 3];

/* ---- ta sama tabela w skali, dla której sięga się po Sparka (ilustracja proporcji, nie pomiar) ---- */

export const big = { rows: '2 mld', columns: 80, needed: neededColumns.length };

/* ---- wyniki lokalnych testów, przepisane z docs/verified-facts.md ---- */

export const lab = {
  /** Joby uruchomione przez samą definicję DataFrame. */
  definitionJobs: [
    ['<code>read.parquet(ścieżka)</code>', '1'],
    ['<code>read.schema(...).parquet(ścieżka)</code>', '0'],
    ['<code>spark.table(...)</code> i <code>filter</code>', '0'],
    ['<code>read.csv</code> z nagłówkiem', '1'],
    ['<code>read.csv</code> z nagłówkiem i <code>inferSchema</code>', '2'],
    ['<code>groupBy(...).pivot("status")</code>', '4'],
    ['<code>groupBy(...).pivot("status", [wartości])</code>', '0']
  ],
  /** Ile wierszy przeszło przez filtr po kolejnych akcjach show(), count(), show(). */
  recount: [9, 18, 27],
  /** To samo po df.cache(): stan po samym cache() i po trzech akcjach. */
  recountCached: [0, 9, 9, 9],
  /** cache() na pliku w 3 partycjach: licznik i liczba partycji w cache po kolejnych krokach. */
  cacheFill: [
    { after: 'cache()', counter: 0, cached: 0 },
    { after: 'take(1)', counter: 3, cached: 1 },
    { after: 'count()', counter: 9, cached: 3 }
  ],
  cachePartitions: 3,
  /** pushdown_lab.py: plik z 400 000 wierszy w 31 row groups, filtr amount > 4500. */
  pushdown: {
    rows: '400 000',
    groups: 31,
    threshold: 4500,
    matching: '39 920',
    table: [
      ['posortowane po <code>amount</code>', 'włączony', '46 138'],
      ['posortowane po <code>amount</code>', 'wyłączony', '400 000'],
      ['nieposortowane', 'włączony', '400 000'],
      ['nieposortowane', 'wyłączony', '400 000']
    ]
  },
  /** Zły rzut "abc" na int przy włączonym ANSI: która akcja kończy się błędem. */
  castOutcomes: [
    ['<code>big.show()</code>', 'tak, przez filtr', '<b>błąd</b> <code>CAST_INVALID_INPUT</code>'],
    ['<code>typed.select("id").collect()</code>', 'nie', 'bez błędu'],
    ['<code>typed.count()</code>', 'nie', 'bez błędu']
  ],
  /** show() bez AQE: liczba partycji po shuffle'u i liczba jobów. */
  showJobs: [
    [1, 1],
    [5, 2],
    [21, 3],
    [200, 5]
  ] as [number, number][],
  scaleUpFactor: 4
};

/** Ile prób potrzebuje show(), gdy sięga po partycje porcjami 1, 4, 16, 64 i tak dalej. Wyjaśnienie z rozdziału. */
export const showTries = (partitions: number, factor = lab.scaleUpFactor): number => {
  let [done, step, tries] = [0, 1, 0];
  while (done < partitions) {
    done += step;
    step *= factor;
    tries++;
  }
  return tries;
};

/* ---- row groups na ilustracji pushdownu: wartości wymyślone ---- */

export interface RowGroup {
  min: number;
  max: number;
}
export const rowGroups = {
  threshold: 1000,
  otherThresholds: { low: 300, high: 2000 },
  sorted: [
    { min: 10, max: 400 },
    { min: 410, max: 850 },
    { min: 900, max: 1800 },
    { min: 1900, max: 5000 }
  ] as RowGroup[],
  scattered: [
    { min: 10, max: 5000 },
    { min: 15, max: 4990 },
    { min: 12, max: 4960 },
    { min: 20, max: 4985 }
  ] as RowGroup[]
};
/** Grupę trzeba rozważyć, gdy jej największa wartość przekracza próg filtra „amount > próg”. */
export const keptGroups = (groups: RowGroup[], limit: number): number => groups.filter(g => g.max > limit).length;
