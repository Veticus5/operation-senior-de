/**
 * Dane przykładów rozdziału Knowledge Base „Databricks Platform & Delta Lake”.
 *
 * Rozdział prowadzi jedną historię: mały sklep internetowy i jego tabela `orders`. Te same wiersze i pliki
 * wracają w częściach o logu, deletion vectors, time travel, OPTIMIZE i Change Data Feed, żeby czytelnik
 * nie musiał za każdym razem uczyć się nowego przykładu.
 *
 * Wszystko tutaj jest wymyślone i dobrane do przykładu. To nie są pomiary ani zapis działania Delta Lake.
 * Liczby w prozie rozdziału są liczone z tych danych, a test chapter.test.ts sprawdza je niezależnie.
 */

/* ---- kolejność części: jedno miejsce, z którego biorą się numery w odsyłaczach ---- */

export const ORDER = [
  'platforma',
  'katalog-plikow',
  'log-transakcyjny',
  'checkpoint-deletion-vectors',
  'rownolegle-zapisy',
  'merge',
  'schemat',
  'time-travel-vacuum',
  'male-pliki-optimize',
  'data-skipping-clustering',
  'control-compute-storage',
  'compute',
  'unity-catalog',
  'change-data-feed',
  'lakeflow',
  'bundles-cicd',
  'microsoft',
  'wybor-platformy'
] as const;
export type PartId = (typeof ORDER)[number];
/** Numer części w rozdziale, liczony od 1. */
export const part = (id: PartId): number => ORDER.indexOf(id) + 1;

/* ---- przerwany job: katalog Parquet bez listy plików ---- */

export const crash = {
  before: [
    { name: 'part-0001', rows: 500 },
    { name: 'part-0002', rows: 500 }
  ],
  /** Job miał dopisać cztery pliki. Padł po dwóch. */
  planned: [
    { name: 'part-0003', rows: 100, written: true },
    { name: 'part-0004', rows: 100, written: true },
    { name: 'part-0005', rows: 100, written: false },
    { name: 'part-0006', rows: 100, written: false }
  ]
};
const sumRows = (files: { rows: number }[]) => files.reduce((n, f) => n + f.rows, 0);
export const crashBefore = sumRows(crash.before);
export const crashWritten = crash.planned.filter(f => f.written);
export const crashSeen = crashBefore + sumRows(crashWritten);
export const crashPlanned = crashBefore + sumRows(crash.planned);

/* ---- życie tabeli orders: commity i pliki ---- */

export interface OrderRow {
  id: number;
  customer: string;
  status: string;
  amount: number;
}
export interface DataFile {
  path: string;
  rows: OrderRow[];
}
export interface Commit {
  version: number;
  /** Dzień, w którym commit powstał. Używa go model retencji. */
  day: number;
  operation: string;
  add: DataFile[];
  remove: string[];
}

const ala: OrderRow = { id: 1, customer: 'Ala', status: 'new', amount: 120 };
const borys: OrderRow = { id: 2, customer: 'Borys', status: 'new', amount: 80 };
const celina: OrderRow = { id: 3, customer: 'Celina', status: 'paid', amount: 200 };
const daria: OrderRow = { id: 4, customer: 'Daria', status: 'new', amount: 50 };
const emil: OrderRow = { id: 5, customer: 'Emil', status: 'new', amount: 310 };
const borysPaid: OrderRow = { ...borys, status: 'paid' };

/** Cztery pierwsze wersje tabeli. Model bez deletion vectors: zmiana wiersza przepisuje cały plik. */
export const commits: Commit[] = [
  { version: 0, day: 0, operation: 'CREATE TABLE', add: [{ path: 'part-a', rows: [ala, borys, celina] }], remove: [] },
  { version: 1, day: 1, operation: 'INSERT', add: [{ path: 'part-b', rows: [daria, emil] }], remove: [] },
  { version: 2, day: 2, operation: 'UPDATE', add: [{ path: 'part-c', rows: [ala, borysPaid, celina] }], remove: ['part-a'] },
  { version: 3, day: 3, operation: 'DELETE', add: [{ path: 'part-d', rows: [daria] }], remove: ['part-b'] }
];
/** Piąty commit pojawia się dopiero w części o OPTIMIZE: skleja dwa pliki w jeden. */
export const optimizeCommit: Commit = {
  version: 4,
  day: 4,
  operation: 'OPTIMIZE',
  add: [{ path: 'part-e', rows: [ala, borysPaid, celina, daria] }],
  remove: ['part-c', 'part-d']
};

/** Lista plików po odtworzeniu commitów od 0 do `version`. Tak samo składa ją czytelnik tabeli. */
export const filesAt = (version: number, log: Commit[] = commits): DataFile[] => {
  const live = new Map<string, DataFile>();
  for (const c of log.filter(x => x.version <= version)) {
    for (const path of c.remove) live.delete(path);
    for (const file of c.add) live.set(file.path, file);
  }
  return [...live.values()];
};
export const rowsAt = (version: number, log: Commit[] = commits): OrderRow[] => filesAt(version, log).flatMap(f => f.rows).sort((a, b) => a.id - b.id);
/** Wszystkie pliki danych zapisane do katalogu do wersji `version`, także te zdjęte już z listy. */
export const writtenUntil = (version: number, log: Commit[] = commits): string[] => log.filter(c => c.version <= version).flatMap(c => c.add.map(f => f.path));
export const lastVersion = commits[commits.length - 1].version;

/* ---- deletion vectors: ta sama zmiana wiersza 2 na dwa sposoby ---- */

export const dvUpdate = {
  /** Bez wektorów: nowy plik z kompletem wierszy starego pliku. */
  copyOnWrite: { rewrittenRows: commits[2].add[0].rows.length, removed: 'part-a' },
  /** Z wektorami: stary plik zostaje, wektor unieważnia jeden wiersz, nowa wersja wiersza idzie do nowego pliku. */
  withVectors: { keptFile: 'part-a', invalidatedIds: [borys.id], newFileRows: 1 }
};

/* ---- checkpoint: ile plików logu czyta czytelnik ---- */

export const checkpoint = { lastCommit: 12, checkpointAt: 10 };
export const logFilesWithout = checkpoint.lastCommit + 1;
export const logFilesWith = 1 + (checkpoint.lastCommit - checkpoint.checkpointAt);

/* ---- równoległe zapisy: cztery pary operacji (domyślny poziom izolacji WriteSerializable) ---- */

export const conflicts = [
  { pair: 'A: INSERT, B: INSERT', overlap: 'Nic. Oba tylko dopisują pliki i żaden nie czyta tabeli', ok: true, result: 'Bez konfliktu: B dostaje kolejny numer' },
  { pair: 'A: UPDATE, B: UPDATE wiersza z tego samego pliku. Tabela sprawdza konflikty na poziomie plików', overlap: 'Plik, który B przeczytał i chciał przepisać. A zdjął go z listy', ok: false, result: '<b>Konflikt</b>: B dostaje błąd i ponawia' },
  { pair: 'To samo, ale tabela sprawdza konflikty na poziomie wierszy (ramka niżej), a joby zmieniają różne wiersze', overlap: 'Ten sam plik, ale inne wiersze', ok: true, result: 'Bez konfliktu' },
  { pair: 'A: INSERT, B: UPDATE', overlap: 'Nic. A tylko dodał nowe pliki', ok: true, result: 'Bez konfliktu' }
];

/* ---- MERGE: tabela klientów i paczka zmian ---- */

export interface CustomerRow {
  id: number;
  name: string;
  tier: string;
  /** Dzień ostatniej zmiany w systemie źródłowym. */
  updatedAt: number;
}
export const merge = {
  target: [
    { id: 1, name: 'Ala', tier: 'silver', updatedAt: 3 },
    { id: 2, name: 'Borys', tier: 'gold', updatedAt: 5 },
    { id: 3, name: 'Celina', tier: 'bronze', updatedAt: 6 },
    { id: 4, name: 'Daria', tier: 'bronze', updatedAt: 8 }
  ] as CustomerRow[],
  source: [
    { id: 2, name: 'Borys', tier: 'silver', updatedAt: 12 },
    { id: 4, name: 'Daria', tier: 'gold', updatedAt: 12 },
    { id: 5, name: 'Emil', tier: 'bronze', updatedAt: 12 }
  ] as CustomerRow[],
  /** Drugi wiersz dla tego samego klucza: paczka przestaje być jednoznaczna. */
  duplicate: { id: 2, name: 'Borys', tier: 'bronze', updatedAt: 12 } as CustomerRow
};
export type MergeTag = 'bez zmian' | 'zmieniony' | 'wstawiony';
export interface MergeOutcome {
  rows: (CustomerRow & { tag: MergeTag; was?: string })[];
  updated: number;
  inserted: number;
  /** Dwa wiersze źródła trafiły w jeden wiersz celu: MERGE kończy się błędem. */
  ambiguous: boolean;
}
/**
 * Wynik polecenia z rozdziału: WHEN MATCHED AND s.updated_at > t.updated_at THEN UPDATE SET *,
 * WHEN NOT MATCHED THEN INSERT *. Model reguł klauzul, bez wykonywania SQL.
 */
export function runMerge(target: CustomerRow[], source: CustomerRow[]): MergeOutcome {
  const ambiguous = target.some(t => source.filter(s => s.id === t.id).length > 1);
  const rows: MergeOutcome['rows'] = target.map(t => {
    const s = source.find(x => x.id === t.id);
    return s && s.updatedAt > t.updatedAt ? { ...s, tag: 'zmieniony', was: t.tier } : { ...t, tag: 'bez zmian' };
  });
  for (const s of source) if (!target.some(t => t.id === s.id)) rows.push({ ...s, tag: 'wstawiony' });
  return { rows, updated: rows.filter(r => r.tag === 'zmieniony').length, inserted: rows.filter(r => r.tag === 'wstawiony').length, ambiguous };
}
export const mergeFirst = runMerge(merge.target, merge.source);
const strip = (rows: MergeOutcome['rows']): CustomerRow[] => rows.map(({ id, name, tier, updatedAt }) => ({ id, name, tier, updatedAt }));
/** Ta sama paczka zastosowana drugi raz, na tabeli po pierwszym MERGE. */
export const mergeSecond = runMerge(strip(mergeFirst.rows), merge.source);
export const onlyInTarget = merge.target.filter(t => !merge.source.some(s => s.id === t.id)).map(t => t.name);

/* ---- schemat: dwie paczki, dwa tryby zapisu ---- */

export const schema = {
  tableColumns: ['id', 'customer', 'status', 'amount'],
  batches: [
    { label: 'Te same 4 kolumny', columns: ['id', 'customer', 'status', 'amount'] },
    { label: '5 kolumn: dochodzi channel', columns: ['id', 'customer', 'status', 'amount', 'channel'] }
  ],
  modes: [
    { label: 'Domyślny (schema enforcement)', evolve: false },
    { label: 'Z ewolucją schematu', evolve: true }
  ]
};
export const schemaOutcome = (batchColumns: string[], evolve: boolean): { ok: boolean; columns: string[] } => {
  const extra = batchColumns.filter(c => !schema.tableColumns.includes(c));
  if (extra.length === 0) return { ok: true, columns: schema.tableColumns };
  return evolve ? { ok: true, columns: [...schema.tableColumns, ...extra] } : { ok: false, columns: schema.tableColumns };
};

/* ---- retencja: które wersje da się jeszcze odczytać ---- */

export const retention = { fileDays: 7, logDays: 30 };
export type VersionStatus = 'bieżąca' | 'dostępna' | 'poza oknem' | 'pliki usunięte' | 'log usunięty';
/** Dzień, w którym plik dostał akcję remove. Brak wyniku oznacza, że plik nadal jest na liście. */
const removedOn = (path: string, log: Commit[]): number | undefined => log.find(c => c.remove.includes(path))?.day;
/**
 * Uproszczony model: wpis logu znika, gdy jest starszy niż retencja logu, a plik danych kwalifikuje się
 * do usunięcia, gdy od akcji remove minęło co najmniej tyle dni, ile wynosi retencja plików.
 */
export function versionStatus(version: number, day: number, vacuumRan: boolean, log: Commit[] = commits): VersionStatus {
  const commit = log.find(c => c.version === version)!;
  if (version === log[log.length - 1].version) return 'bieżąca';
  if (day - commit.day > retention.logDays) return 'log usunięty';
  const expired = filesAt(version, log).some(f => {
    const removed = removedOn(f.path, log);
    return removed !== undefined && day - removed >= retention.fileDays;
  });
  if (!expired) return 'dostępna';
  return vacuumRan ? 'pliki usunięte' : 'poza oknem';
}
/** Pliki, które VACUUM usunąłby danego dnia. */
export const vacuumedOn = (day: number, log: Commit[] = commits): string[] =>
  writtenUntil(log[log.length - 1].version, log).filter(path => {
    const removed = removedOn(path, log);
    return removed !== undefined && day - removed >= retention.fileDays;
  });
export const travelDays = { early: 5, mid: 9, late: 40 };

/** Koszt dłuższej retencji: ile starych danych leży w magazynie obok bieżących. */
export const retentionCost = { tableGb: 100, rewrittenShare: 0.2 };
export const rewrittenPerDayGb = retentionCost.tableGb * retentionCost.rewrittenShare;
export const extraGb = (days: number) => rewrittenPerDayGb * days;

/* ---- małe pliki i kompaktowanie ---- */

export const compaction = { smallFiles: 24, smallMb: 5 };
export const compactedMb = compaction.smallFiles * compaction.smallMb;
export const compactionStates = [
  { label: 'Przed OPTIMIZE', current: compaction.smallFiles, stored: compaction.smallFiles, storedMb: compactedMb },
  { label: 'Po OPTIMIZE', current: 1, stored: compaction.smallFiles + 1, storedMb: 2 * compactedMb },
  { label: 'Po VACUUM (po okresie retencji)', current: 1, stored: 1, storedMb: compactedMb }
];

/* ---- data skipping: cztery pliki w dwóch układach ---- */

export const clustering = {
  value: 417,
  layouts: [
    { label: 'Bez układu', note: 'zakresy plików się pokrywają', files: [[3, 998], [1, 1000], [12, 987], [5, 995]] as [number, number][] },
    { label: 'Po CLUSTER BY (customer_id)', note: 'zakresy plików się nie nakładają', files: [[1, 250], [251, 500], [501, 750], [751, 1000]] as [number, number][] }
  ]
};
export const filesToOpen = (files: [number, number][], value: number) => files.filter(([min, max]) => min <= value && value <= max).length;

/* ---- Change Data Feed: zmiany wynikają z commitów tabeli orders ---- */

export interface Change {
  row: OrderRow;
  type: 'insert' | 'update_preimage' | 'update_postimage' | 'delete';
  version: number;
}
/** Zmiany na poziomie wiersza między wersją poprzednią a `version`. */
export const changesAt = (version: number, log: Commit[] = commits): Change[] => {
  const before = rowsAt(version - 1, log);
  const after = rowsAt(version, log);
  const out: Change[] = [];
  for (const row of after) {
    const old = before.find(r => r.id === row.id);
    if (!old) out.push({ row, type: 'insert', version });
    else if (JSON.stringify(old) !== JSON.stringify(row)) out.push({ row: old, type: 'update_preimage', version }, { row, type: 'update_postimage', version });
  }
  for (const row of before) if (!after.some(r => r.id === row.id)) out.push({ row, type: 'delete', version });
  return out;
};
export const cdf = { from: 2, to: 3 };
export const cdfChanges = [...changesAt(cdf.from), ...changesAt(cdf.to)];

/* ---- Unity Catalog: obiekty i reguła odczytu ---- */

export const uc = {
  catalog: 'prod',
  schemas: ['sales', 'finance', 'support'],
  tables: [
    { schema: 'sales', name: 'orders' },
    { schema: 'sales', name: 'customers' },
    { schema: 'finance', name: 'invoices' },
    { schema: 'support', name: 'call_recordings' }
  ],
  volumes: [
    { schema: 'sales', name: 'landing' },
    { schema: 'support', name: 'recordings' }
  ]
};
export type GrantLevel = 'catalog' | 'schema' | 'table';
/**
 * Co przeczyta analityk, gdy SELECT jest nadany na katalogu prod, schemacie prod.sales albo tabeli
 * prod.sales.orders, a USE CATALOG i USE SCHEMA ma (albo nie) tylko dla schematu sales.
 */
export const readable = (grant: GrantLevel, hasUse: boolean): string[] =>
  uc.tables
    .filter(t => {
      const covered = grant === 'catalog' || (grant === 'schema' && t.schema === 'sales') || (grant === 'table' && t.schema === 'sales' && t.name === 'orders');
      return covered && hasUse && t.schema === 'sales';
    })
    .map(t => t.name);

/* ---- nagrania i ich metadane: plik zostaje plikiem ---- */

export const recordings = {
  volumePath: '/Volumes/prod/support/recordings',
  rows: [
    ['412', 'call-0412.mp3', '318', '2026-11-03'],
    ['413', 'call-0413.mp3', '95', '2026-11-03'],
    ['414', 'call-0414.mp3', '641', '2026-11-04']
  ]
};
