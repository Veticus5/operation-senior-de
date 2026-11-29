/**
 * Dane przykładów rozdziału Knowledge Base „Apache Spark Fundamentals”.
 *
 * Jeden przykład wraca w całym rozdziale: mały sklep, 12 zamówień w trzech kawałkach i dzienny przychód
 * z zamówień opłaconych. Te same wiersze służą do pokazania liczenia po kawałku (część 1), shuffle'u
 * i etapów (część 5) oraz wyniku kodu DataFrame (część 8).
 *
 * Wszystko tutaj jest wymyślone i dobrane do przykładu. To nie są pomiary. Dwa wyniki z uruchomienia,
 * na które rozdział się powołuje, pochodzą z labs/interview_bank/spark_checks.py i są opisane w tekście
 * razem z zakresem. Liczby w prozie są liczone z tych danych, a test chapter.test.ts sprawdza je niezależnie.
 */

/* ---- kolejność części: jedno miejsce, z którego biorą się numery w odsyłaczach ---- */

export const ORDER = [
  'jedna-maszyna',
  'silnik-rozproszony',
  'driver-executory',
  'rownoleglosc',
  'etapy-shuffle',
  'awarie',
  'dataframe',
  'pamiec-drivera',
  'spark-pyspark-databricks',
  'wybor-narzedzia'
] as const;
export type PartId = (typeof ORDER)[number];
/** Numer części w rozdziale, liczony od 1. */
export const part = (id: PartId): number => ORDER.indexOf(id) + 1;

/* ---- zbiór kontra pamięć jednej maszyny ---- */

export const fit = {
  ramGb: 64,
  chunkMb: 128,
  /** Rozmiary zbioru po wczytaniu do pamięci. */
  sizes: [
    { gb: 4, verdict: 'mieści się z dużym zapasem' },
    { gb: 40, verdict: 'mieści się tylko na papierze' },
    { gb: 400, verdict: 'nie mieści się' }
  ]
};
export const chunksOf = (gb: number) => Math.round((gb * 1024) / fit.chunkMb);

/* ---- 12 zamówień w trzech kawałkach ---- */

export interface Order {
  id: number;
  day: string;
  status: 'paid' | 'new';
  amount: number;
}
export interface Chunk {
  name: string;
  rows: Order[];
}
export const chunks: Chunk[] = [
  {
    name: 'A',
    rows: [
      { id: 1, day: '11-01', status: 'paid', amount: 100 },
      { id: 2, day: '11-01', status: 'new', amount: 40 },
      { id: 3, day: '11-02', status: 'paid', amount: 60 },
      { id: 4, day: '11-01', status: 'paid', amount: 50 }
    ]
  },
  {
    name: 'B',
    rows: [
      { id: 5, day: '11-02', status: 'paid', amount: 80 },
      { id: 6, day: '11-03', status: 'paid', amount: 30 },
      { id: 7, day: '11-02', status: 'new', amount: 20 },
      { id: 8, day: '11-01', status: 'paid', amount: 70 }
    ]
  },
  {
    name: 'C',
    rows: [
      { id: 9, day: '11-03', status: 'paid', amount: 90 },
      { id: 10, day: '11-03', status: 'new', amount: 10 },
      { id: 11, day: '11-02', status: 'paid', amount: 40 },
      { id: 12, day: '11-03', status: 'paid', amount: 60 }
    ]
  }
];
export const allOrders = chunks.flatMap(c => c.rows);
export const days = [...new Set(allOrders.map(o => o.day))].sort();
export const paid = (rows: Order[]) => rows.filter(o => o.status === 'paid');
/** Sumy częściowe jednego kawałka: przychód z opłaconych zamówień na dzień, tylko dla dni obecnych w kawałku. */
export const partialSums = (chunk: Chunk): { day: string; sum: number }[] =>
  days
    .map(day => ({ day, rows: paid(chunk.rows).filter(o => o.day === day) }))
    .filter(x => x.rows.length > 0)
    .map(x => ({ day: x.day, sum: x.rows.reduce((n, o) => n + o.amount, 0) }));
/** Wynik końcowy: sumy częściowe wszystkich kawałków złożone po dniu. */
export const dailyRevenue = days.map(day => ({
  day,
  parts: chunks.map(c => partialSums(c).find(p => p.day === day)?.sum ?? 0),
  total: chunks.reduce((n, c) => n + (partialSums(c).find(p => p.day === day)?.sum ?? 0), 0)
}));
export const paidCount = paid(allOrders).length;
export const partialCount = chunks.reduce((n, c) => n + partialSums(c).length, 0);

/* ---- równoległość: executory, rdzenie i partycje ---- */

export const cluster = { coresPerExecutor: 2 };
/** Ile tasków działa naraz w jednym etapie i ile rdzeni zostaje bez pracy. */
export const clusterRun = (executors: number, partitions: number, cores = cluster.coresPerExecutor) => {
  const slots = executors * cores;
  const busy = Math.min(partitions, slots);
  return { executors, slots, tasks: partitions, busy, rounds: Math.ceil(partitions / slots), idle: slots - busy };
};
/** Warianty z tabeli równoległości: [executory, partycje]. */
export const clusterCases = [
  [2, 8],
  [4, 8],
  [4, 2],
  [1, 16]
].map(([e, n]) => clusterRun(e, n));
/** Ten sam rachunek w większej skali: 8 executorów po 4 rdzenie i 4 partycje. */
export const bigCluster = clusterRun(8, 4, 4);

/* ---- aplikacja z ilustracji: 2 executory, 4 partycje ---- */

export const app = { executors: 2, partitions: 4 };

/* ---- wyniki lokalnych testów, na które powołuje się rozdział (labs/interview_bank/spark_checks.py) ---- */

export const lab = {
  scope: 'PySpark 4.0.1 i 4.3.0, ustawienia domyślne, jedna maszyna',
  parallel: { partitions: 12, threads: 3, tasks: 12, atOnce: 3 },
  /** groupBy(k).sum: ile rekordów trafiło do shuffle'u. */
  partialAgg: { rows: 100_000, keys: 50, partitions: 3, shuffled: 150 }
};

/* ---- wybór narzędzia: trzy sytuacje ---- */

export const scenarios = [
  {
    title: 'Jednorazowa analiza małego pliku',
    setup: 'Klient przysłał plik CSV, 300 MB. Masz jednorazowo sprawdzić jakość danych i policzyć kilka statystyk.',
    pick: 'pandas',
    why: 'Plik mieści się w pamięci laptopa z dużym zapasem, a wynik masz po kilku linijkach. Spark też by to policzył, ale uruchamianie silnika rozproszonego dla jednego małego pliku niczego nie daje.',
    scope: 'Granica nie jest sztywna. Dokumentacja pandas ostrzega, że kłopoty zaczynają się już przy zbiorach, które zajmują znaczną część pamięci.'
  },
  {
    title: 'Raport z danych, które są już w hurtowni',
    setup: 'Zamówienia i klienci są już w Snowflake, razem 200 GB. Potrzebny jest dzienny raport przychodu, a wszystkie transformacje dają się zapisać w SQL.',
    pick: 'hurtownia',
    why: 'Dane już tam są, SQL wystarcza, a hurtownia sama rozkłada obliczenia na wiele maszyn. Wyciąganie danych do Sparka oznaczałoby kopiowanie ich i drugi system do utrzymania, bez żadnej korzyści.',
    scope: 'Odpowiedź by się zmieniła, gdyby doszła logika, której nie da się rozsądnie zapisać w SQL, albo gdyby te same dane miały zasilać streaming lub trenowanie modeli.'
  },
  {
    title: 'Duże pliki w storage i własny kod',
    setup: 'Codziennie do S3 trafia 2 TB logów w JSON. Trzeba je sparsować własną logiką w Pythonie, oczyścić i zapisać jako tabele w otwartym formacie, z których skorzysta kilka narzędzi.',
    pick: 'Spark',
    why: 'Dane są plikami w storage, jest ich więcej, niż pomieści jedna maszyna, a logika wychodzi poza SQL. Spark czyta pliki tam, gdzie leżą, i rozkłada pracę na executory.',
    scope: 'Hurtownia też potrafi ładować JSON. Spark wygrywa tu przez połączenie trzech rzeczy: skali, własnego kodu i tego, że wynik ma zostać w otwartym formacie w Twoim storage.'
  }
];
