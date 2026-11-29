import { describe, expect, it } from 'vitest';
import { lessons } from '@content/index';
import { glossary } from '@content/glossary';
import { chapters, chapterById, type KbBlock, type KbFigure } from '@content/knowledge-base/index';
import facts from '../../../../docs/verified-facts.md?raw';
import { parseRich, termIds } from '../lib/richText';
import * as modeling from '@content/data-modeling/dimensional-modeling/lesson';
import * as snow from '@content/snowflake/architecture/lesson';
import * as shop from '@content/knowledge-base/databricks/example';
import { versions } from '@content/knowledge-base/databricks/comparison';
import * as fundamentals from '@content/spark/fundamentals/lesson';
import * as office from '@content/knowledge-base/spark-fundamentals/example';
import * as lazy from '@content/spark/lazy-evaluation/lesson';
import { credits, inherited, mustScan } from '../academy/snowflake-architecture/Visuals';
import { countryReport, fanoutResult, fanoutRows, matchVersions, mrrByMonth, refundRates, rlsView, semanticCount, threeNumbers, totalRevenue } from '../academy/data-modeling/model';
import { END, cellCounts, chapterRich, contentHash, outline, pdfPath, readingMinutes, scannedParts, wordCount } from './outline';
import { renderPrintDocument } from './print';
import * as lazyKb from '@content/knowledge-base/spark-lazy-evaluation/example';
import lazyLabSource from '../../../../labs/lazy_evaluation/lazy_lab.py?raw';
import manifest from './pdf-manifest.json';

const pdfFiles = Object.keys(import.meta.glob('../../public/kb/*.pdf', { query: '?url' }));
const pdfs: Record<string, { contentHash: string; pages: number; bytes: number } | undefined> = manifest;
const blocks = (id: string): KbBlock[] => chapterById(id)!.sections.flatMap(s => s.blocks);
const figures = (id: string): KbFigure[] => blocks(id).flatMap(b => (b.type === 'figure' ? [b.figure] : []));
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Najdłuższa linia kodu, która mieści się bez zawijania na stronie PDF i na ekranie 390 px. */
const CODE_WIDTH = 44;

describe('Knowledge Base: rejestr rozdziałów', () => {
  it('ma unikalne identyfikatory, które nadają się na adres i nazwę pliku', () => {
    const ids = chapters.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(SLUG);
  });
  it('nie zmienił identyfikatorów, bo są częścią adresów i nazw plików PDF', () => {
    expect(chapters.map(c => c.id)).toEqual(['database-architecture', 'advanced-data-modeling', 'snowflake-architecture-performance', 'databricks-platform-delta-lake', 'spark-fundamentals', 'spark-lazy-evaluation']);
    expect(chapterById('database-architecture')!.sections.map(s => s.id)).toEqual([
      'oltp-olap', 'wiersze-kolumny', 'projekt-logiczny-fizyczny', 'normalizacja', 'denormalizacja', 'klucze', 'indeksy',
      'pruning', 'plan-wykonania', 'transakcje', 'warehouse-lake-lakehouse', 'etl-elt', 'storage-compute', 'dobor-architektury'
    ]);
    expect(chapterById('advanced-data-modeling')!.sections.map(s => s.id)).toEqual([
      'fakty-i-wymiary', 'ziarno', 'fan-out', 'rodzaje-faktow-i-addytywnosc', 'klucze-zastepcze', 'nietypowe-fakty-i-wymiary', 'ksztalt-modelu',
      'scd', 'punkt-w-czasie', 'spoznione-dane', 'warstwa-semantyczna', 'kardynalnosc', 'rls', 'pre-agregacje', 'power-bi-looker', 'gdzie-logika',
      'metodyki', 'projektowanie'
    ]);
    expect(chapterById('snowflake-architecture-performance')!.sections.map(s => s.id)).toEqual([
      'trzy-warstwy', 'rozdzielenie-storage-compute', 'mikropartycje-pruning', 'clustering', 'cache', 'query-profile', 'skalowanie', 'metoda-strojenia',
      'koszty', 'streams-tasks', 'time-travel-fail-safe', 'klony', 'role', 'izolacja-sharing', 'porownanie'
    ]);
    expect(chapterById('databricks-platform-delta-lake')!.sections.map(s => s.id)).toEqual([
      'platforma', 'katalog-plikow', 'log-transakcyjny', 'checkpoint-deletion-vectors', 'rownolegle-zapisy', 'merge', 'schemat', 'time-travel-vacuum',
      'male-pliki-optimize', 'data-skipping-clustering', 'control-compute-storage', 'compute', 'unity-catalog', 'change-data-feed', 'lakeflow',
      'bundles-cicd', 'microsoft', 'wybor-platformy'
    ]);
    expect(chapterById('spark-fundamentals')!.sections.map(s => s.id)).toEqual([
      'jedna-maszyna', 'silnik-rozproszony', 'driver-executory', 'rownoleglosc', 'etapy-shuffle', 'awarie', 'dataframe', 'pamiec-drivera',
      'spark-pyspark-databricks', 'wybor-narzedzia'
    ]);
    expect(chapterById('spark-lazy-evaluation')!.sections.map(s => s.id)).toEqual([
      'linijka-po-linijce', 'transformacje-akcje', 'przed-akcja', 'plan-po-optymalizacji', 'predicate-pushdown', 'druga-akcja', 'cache', 'bledy', 'joby',
      'w-praktyce'
    ]);
  });
});

describe.each(chapters)('Knowledge Base: rozdział $id', chapter => {
  it('ma komplet części: wstęp, treść, podsumowanie, słownik, błędne przekonania i źródła', () => {
    expect(chapter.lead.length).toBeGreaterThan(0);
    expect(chapter.sections.length).toBeGreaterThan(0);
    expect(chapter.keyPoints.length).toBeGreaterThanOrEqual(5);
    expect(chapter.glossary.length).toBeGreaterThanOrEqual(10);
    expect(chapter.misconceptions.length).toBeGreaterThanOrEqual(5);
    expect(chapter.sources.length).toBeGreaterThan(0);
    expect(chapter.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(readingMinutes(chapter)).toBeGreaterThan(0);
    for (const section of chapter.sections) expect(section.blocks.length, section.id).toBeGreaterThan(0);
  });
  it('wskazuje na istniejącą lekcję, jeśli ją podaje', () => {
    if (chapter.lessonId) expect(lessons.some(l => l.id === chapter.lessonId)).toBe(true);
  });
  it('ma unikalne identyfikatory części, różne od sekcji zamykających', () => {
    const ids = outline(chapter).map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(SLUG);
    expect(outline(chapter).slice(-4).map(e => e.id)).toEqual([END.keyPoints.id, END.glossary.id, END.misconceptions.id, END.sources.id]);
  });
  it('każdy fragment HTML się parsuje, a użyte hasła słownika platformy istnieją', () => {
    for (const html of chapterRich(chapter)) {
      expect(() => parseRich(html), html.slice(0, 60)).not.toThrow();
      for (const id of termIds(html)) expect(glossary[id], id).toBeDefined();
    }
  });
  it('tabele mają tyle komórek w wierszu, ile kolumn', () => {
    for (const block of chapter.sections.flatMap(s => s.blocks)) {
      if (block.type === 'table') for (const row of block.rows) expect(row.length, block.columns.join('|')).toBe(block.columns.length);
      if (block.type === 'tables') {
        for (const t of block.tables) {
          for (const key of t.key) expect(t.columns, t.name).toContain(key);
          for (const row of t.rows) expect(row.length, t.name).toBe(t.columns.length);
        }
      }
    }
  });
  it(`kod SQL, YAML i Python mieści się w ${CODE_WIDTH} znakach na linię`, () => {
    for (const block of chapter.sections.flatMap(s => s.blocks)) {
      if (block.type !== 'code' || block.lang === 'plan') continue;
      for (const line of block.code.split('\n')) expect(line.length, line).toBeLessThanOrEqual(CODE_WIDTH);
    }
  });
  it('ilustracje mają spójne dane', () => {
    for (const block of chapter.sections.flatMap(s => s.blocks)) {
      if (block.type !== 'figure') continue;
      const f = block.figure;
      expect(block.caption, 'ilustracja jest podpisana jako ilustracja').toMatch(/^Ilustracja\./);
      if (f.kind === 'cells') {
        for (const row of f.rows) expect(row.length).toBe(f.columns.length);
        for (const c of f.need) expect(c).toBeLessThan(f.columns.length);
      }
      if (f.kind === 'path') for (const step of f.steps) expect(step.options[step.pick], step.name).toBeDefined();
      if (f.kind === 'partitions') {
        for (const layout of f.layouts) for (const [min, max] of layout.parts) expect(min >= 1 && min <= max && max <= f.units.length, layout.label).toBe(true);
      }
    }
  });
  it('słownik rozdziału jest alfabetyczny i bez powtórzeń', () => {
    const terms = chapter.glossary.map(g => g.term);
    expect(new Set(terms).size).toBe(terms.length);
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b, 'pl')));
  });
  it('każde źródło jest spisane w docs/verified-facts.md', () => {
    const urls = chapter.sources.map(s => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) {
      expect(url).toMatch(/^https:\/\//);
      expect(facts.includes(url), url).toBe(true);
    }
  });
  it('ma aktualny PDF: plik istnieje, a skrót treści w manifeście zgadza się z bieżącą treścią', () => {
    // Nie zgadza się? Treść zmieniła się po wygenerowaniu PDF. Uruchom: npm run kb:pdf
    expect(pdfFiles.some(f => f.endsWith(`/public/${pdfPath(chapter.id)}`)), pdfPath(chapter.id)).toBe(true);
    expect(pdfs[chapter.id]?.contentHash, 'uruchom npm run kb:pdf').toBe(contentHash(chapter));
    expect(pdfs[chapter.id]!.pages).toBeGreaterThan(1);
  });
  it('dokument do PDF zawiera każdą część dokładnie raz i każdy link ze spisu treści ma cel', () => {
    const html = renderPrintDocument([chapter], { css: '', fontCss: '' });
    for (const entry of outline(chapter)) {
      expect(html.split(`id="${entry.id}"`).length - 1, entry.id).toBe(1);
      expect(html.includes(`href="#${entry.id}"`), entry.id).toBe(true);
    }
    expect(html).toContain('<html lang="pl">');
  });
});

describe('Knowledge Base: skrót treści i podręcznik z wielu rozdziałów', () => {
  it('skrót zmienia się razem z treścią', () => {
    const chapter = chapters[0];
    expect(contentHash(chapter)).toBe(contentHash({ ...chapter }));
    expect(contentHash({ ...chapter, subtitle: `${chapter.subtitle}.` })).not.toBe(contentHash(chapter));
    expect(contentHash({ ...chapter, lead: [...chapter.lead].reverse() })).not.toBe(contentHash(chapter));
  });
  it('kilka rozdziałów w jednym dokumencie nie daje powtórzonych kotwic', () => {
    const second = { ...chapters[0], id: 'drugi-rozdzial' };
    const html = renderPrintDocument([chapters[0], second], { css: '', fontCss: '', title: 'Podręcznik' });
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    expect(ids.length).toBe(2 * outline(chapters[0]).length);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(html.includes(`href="#${id}"`), id).toBe(true);
  });
});

describe('Knowledge Base: liczby w tekście rozdziału Database & Data Architecture wynikają z danych ilustracji', () => {
  const id = 'database-architecture';
  it('zapis wierszowy czyta 30 wartości, żeby użyć 12, a kolumnowy czyta 12', () => {
    const f = figures(id).find(x => x.kind === 'cells')!;
    if (f.kind !== 'cells') throw new Error('brak ilustracji zapisu');
    expect(cellCounts(f.rows.length, f.columns.length, f.need, 'row')).toEqual({ read: 30, needed: 12, total: 30 });
    expect(cellCounts(f.rows.length, f.columns.length, f.need, 'column')).toEqual({ read: 12, needed: 12, total: 30 });
  });
  it('filtr po marcu czyta 1 z 8 mikropartycji przy danych ułożonych po dacie i 7 z 8 przy wymieszanych', () => {
    const f = figures(id).find(x => x.kind === 'partitions')!;
    if (f.kind !== 'partitions') throw new Error('brak ilustracji mikropartycji');
    expect(f.layouts.map(l => scannedParts(l.parts, f.filter.range).filter(Boolean).length)).toEqual([1, 7]);
    expect(f.layouts.every(l => l.parts.length === 8)).toBe(true);
  });
  it('droga przez indeks ma trzy poziomy drzewa i jedną stronę tabeli', () => {
    const f = figures(id).find(x => x.kind === 'path')!;
    if (f.kind !== 'path') throw new Error('brak ilustracji indeksu');
    expect(f.steps.length).toBe(4);
    expect(f.total).toContain('4 zamiast 10 000');
  });
  it('tabela denormalizacji i tabela izolacji zgadzają się z tekstem', () => {
    const tables = blocks(id).flatMap(b => (b.type === 'table' ? [b] : []));
    expect(tables.find(t => t.columns[1] === 'Znormalizowany (3NF)')!.rows.map(r => r.slice(1))).toEqual([['2', '0'], ['2', '4'], ['1', '3']]);
    expect(tables.find(t => t.columns[0] === 'Poziom izolacji')!.rows).toEqual([
      ['Read uncommitted', 'możliwy', 'możliwy', 'możliwy'],
      ['Read committed', 'wykluczony', 'możliwy', 'możliwy'],
      ['Repeatable read', 'wykluczony', 'wykluczony', 'możliwy'],
      ['Serializable', 'wykluczony', 'wykluczony', 'wykluczony']
    ]);
  });
});

describe('Knowledge Base: liczby w tekście rozdziału Advanced Data Modeling wynikają z danych lekcji', () => {
  const id = 'advanced-data-modeling';
  const chapter = chapterById(id)!;
  const section = (sectionId: string) => chapter.sections.find(s => s.id === sectionId)!.blocks;
  const text = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'p' ? [b.html] : b.type === 'list' ? b.items : b.type === 'callout' ? b.html : [])).join(' ');
  const tableBy = (sectionId: string, column: string) => {
    const found = section(sectionId).find(b => b.type === 'table' && b.columns.includes(column));
    if (found?.type !== 'table') throw new Error(`brak tabeli z kolumną ${column}`);
    return found.rows.map(r => r.map(c => c.replace(/<\/?b>/g, '')));
  };
  const minis = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'tables' ? b.tables : []));
  const code = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'code' ? [b] : []));
  /** Zapytanie bez komentarzy i z pojedynczymi odstępami: rozdział łamie linie inaczej niż lekcja. */
  const flat = (q: string) => q.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim();
  const report = (mode: 'pit' | 'current' | 'natural') => Object.fromEntries(countryReport(mode).rows.map(r => [r.country, String(r.revenue)]));

  it('trzy liczby z pierwszej części to wpłaty lutego, MRR i MRR po błędnym złączeniu', () => {
    expect(threeNumbers()).toEqual({ cash: 28, mrr: 36, fanned: 56 });
    expect(text('fakty-i-wymiary')).toContain('<b>28</b>, <b>36</b> i <b>56 EUR</b>');
    const [subscriptions, transactions] = minis('fakty-i-wymiary');
    expect(subscriptions.rows.length).toBe(4);
    expect(transactions.rows.length).toBe(10);
    // Wiersz T-4 rozpisany po kluczach wskazuje istniejące wiersze wymiarów.
    expect(tableBy('fakty-i-wymiary', 'Kolumna faktu').map(r => r[2])).toEqual(['20260201: 2026-02-01, weekend', '2: Ben, DE', '3: Kino Monthly', '2: Kino Nord', 'T-4', '8.00']);
  });
  it('ziarno: żadne z czterech ziaren nie odpowiada na wszystkie trzy pytania', () => {
    const rows = tableBy('ziarno', 'Jeden wiersz to');
    expect(rows.length).toBe(4);
    for (const row of rows) expect(row.slice(1).every(c => c === 'tak'), row[0]).toBe(false);
    for (const q of [1, 2, 3]) expect(rows.some(r => r[q] === 'tak')).toBe(true);
  });
  it('fan-out: 4 subskrypcje stają się 6 wierszami, MRR wychodzi 56 zamiast 36, a przychód się zgadza', () => {
    expect(tableBy('fan-out', 'Transakcja').length).toBe(fanoutRows('wrong').length);
    const [wrong, right] = [fanoutResult('wrong'), fanoutResult('right')];
    expect(tableBy('fan-out', 'Przychód')).toEqual([
      ...wrong.byPublisher.map((w, i) => [w.publisher, String(w.mrr), String(right.byPublisher[i].mrr), String(w.revenue)]),
      ['Razem', '56', '36', '144']
    ]);
    expect([wrong.mrr, right.mrr, right.revenue, right.rows]).toEqual([56, 36, 144, 4]);
    const lanes = figures(id).find(f => f.kind === 'lanes')!;
    if (lanes.kind !== 'lanes') throw new Error('brak ilustracji fan-outu');
    expect(lanes.lanes.map(l => l.steps.map(s => s.where))).toEqual([['4 wiersze', '6 wierszy', 'zamiast 36'], ['6 wierszy', '4 wiersze', '4 wiersze']]);
    for (const lane of lanes.lanes) expect(lane.steps.length).toBe(3);
  });
  it('zapytania SQL to te same zapytania co w lekcji, tylko inaczej połamane', () => {
    const [wrong, right] = code('fan-out');
    expect(flat(wrong.code)).toBe(flat(modeling.fanout.sql.wrong));
    expect(flat(right.code)).toBe(flat(modeling.fanout.sql.right));
    const pit = code('punkt-w-czasie');
    expect(pit.slice(0, 3).map(c => c.code)).toEqual([modeling.pit.sql.natural, modeling.pit.sql.current, modeling.pit.sql.pit]);
    expect(flat(pit[3].code)).toBe(flat(modeling.pit.asofCode));
  });
  it('rodzaje tabel faktów: 5, 6 i 2 wiersze na koniec kwietnia, a zmienia się tylko narastająca migawka', () => {
    expect(minis('rodzaje-faktow-i-addytywnosc').map(t => t.rows.length)).toEqual([5, 6, 2]);
    expect(minis('rodzaje-faktow-i-addytywnosc')[2].rows[0]).toContain('03-18');
    expect(tableBy('rodzaje-faktow-i-addytywnosc', 'Miesiąc')).toEqual([
      ['styczeń', '2 nowe wiersze', '2 nowe wiersze', '2 nowe wiersze'],
      ['luty', '1 nowy wiersz', '2 nowe wiersze', 'bez zmian'],
      ['marzec', '2 nowe wiersze', '1 nowy wiersz', 'zmiana w istniejącym wierszu'],
      ['kwiecień', 'nic nie przybywa', '1 nowy wiersz', 'bez zmian']
    ]);
  });
  it('addytywność: 162, 90 oraz 5,6% wobec 11,1%', () => {
    expect(totalRevenue()).toBe(162);
    expect(mrrByMonth().map(m => m.mrr)).toEqual([28, 36, 26]);
    expect(mrrByMonth().reduce((n, m) => n + m.mrr, 0) / 3).toBe(30);
    expect(+(refundRates().overall * 100).toFixed(1)).toBe(11.1);
    expect(+(refundRates().averageOfRates * 100).toFixed(1)).toBe(5.6);
    const sums = section('rodzaje-faktow-i-addytywnosc').flatMap(b => (b.type === 'table' && b.columns.length === 2 ? [b.rows[b.rows.length - 1][1]] : []));
    expect(sums).toEqual(['<b>162</b>', '<b>90</b> (wynik bez sensu)', '<b>5,6%</b> (wynik bez sensu)']);
    for (const n of ['162 EUR', '90 EUR', '(26)', '(30)', '5,6%', '11,1%']) expect(text('rodzaje-faktow-i-addytywnosc')).toContain(n);
  });
  it('tabela pomostowa: bez wag 308, z wagami 162', () => {
    const revenue = (key: number) => modeling.data.transactions.filter(t => modeling.data.products.find(x => x.id === modeling.data.subscriptions.find(s => s.id === t.sub)!.product)!.key === key).reduce((n, t) => n + t.amount, 0);
    const bridge = minis('nietypowe-fakty-i-wymiary').find(t => t.name === 'bridge_product_category')!;
    const total = (weighted: boolean) => bridge.rows.reduce((n, [key, , weight]) => n + revenue(+key) * (weighted ? +weight : 1), 0);
    expect([total(false), total(true)]).toEqual([308, 162]);
    expect(tableBy('nietypowe-fakty-i-wymiary', 'Kategoria').at(-1)).toEqual(['Razem', '308', '162']);
  });
  it('SCD i złączenie punkt-w-czasie: raporty per kraj zgadzają się z modelem lekcji', () => {
    const [current, pit, natural] = [report('current'), report('pit'), report('natural')];
    expect(tableBy('scd', 'Kraj')).toEqual([['DE', 'brak', pit.DE], ['FR', current.FR, pit.FR], ['PL', current.PL, pit.PL], ['Razem', '162', '162']]);
    expect(tableBy('scd', 'Kraj')).toEqual([['DE', 'brak', '18'], ['FR', '96', '96'], ['PL', '66', '48'], ['Razem', '162', '162']]);
    expect(tableBy('punkt-w-czasie', 'Kraj')).toEqual([
      ['DE', natural.DE, 'brak', pit.DE],
      ['FR', natural.FR, current.FR, pit.FR],
      ['PL', natural.PL, current.PL, pit.PL],
      ['Razem', String(countryReport('natural').total), '162', '162']
    ]);
    expect(countryReport('natural').total).toBe(198);
    expect(text('punkt-w-czasie')).toContain('ze 162 do 198 EUR');
    // Wymiar typu 2 pokazuje wszystkie wersje, a typ 1 tylko bieżący kraj Bena.
    const [type1, type2] = minis('scd');
    expect(type1.rows.find(r => r[1] === 'C-102')![3]).toBe('PL');
    expect(type2.rows.filter(r => r[1] === 'C-102').map(r => r[2])).toEqual(['DE', 'PL']);
  });
  it('spóźniony fakt z 8 lutego dostaje klucz 2, a nie bieżący klucz 4', () => {
    const late = { id: 'T-11', date: '2026-02-08', sub: 'S-2', type: 'payment' as const, amount: 10 };
    expect(matchVersions(late, 'pit').map(v => v.key)).toEqual([2]);
    expect(matchVersions(late, 'current').map(v => v.key)).toEqual([4]);
    const path = figures(id).find(f => f.kind === 'path')!;
    if (path.kind !== 'path') throw new Error('brak ilustracji spóźnionego faktu');
    expect(path.steps[1].options[path.steps[1].pick]).toBe('klucz 2: DE, od 01-08 do 02-10');
    expect(path.steps[2].options).toEqual(['customer_key = 2']);
    expect(path.total).toContain('klucz 2 (DE), a nie bieżący klucz 4 (PL)');
  });
  it('warstwa semantyczna: trzy zespoły dostają 4, 5 i 8', () => {
    expect(tableBy('warstwa-semantyczna', 'Zespół').map(r => r[3])).toEqual(modeling.semantic.presets.map(x => String(semanticCount(modeling.semantic.subs, x).value)));
    expect(tableBy('warstwa-semantyczna', 'Zespół').map(r => r[3])).toEqual(['4', '5', '8']);
  });
  it('RLS: 8 z 10 transakcji i 146 EUR, 2 z 10 i 16 EUR, 10 z 10 i 162 EUR', () => {
    const views = modeling.rls.users.map(u => rlsView(u.publishers));
    expect(tableBy('rls', 'Kto patrzy').map(r => r.slice(2))).toEqual(views.map(v => [`${v.visible.length} z 10`, `${v.revenue} EUR`]));
    expect(views.map(v => v.revenue)).toEqual([146, 16, 162]);
  });
  it('projekt raportu rezygnacji: MRR 28, 36, 26 wynika z nowej S-3 i utraconej S-2', () => {
    const at = (month: string) => modeling.data.snapshot.filter(r => r.month === month);
    const diff = (from: string, to: string) => ({
      gained: at(to).filter(r => !at(from).some(x => x.sub === r.sub)).map(r => [r.sub, r.mrr]),
      lost: at(from).filter(r => !at(to).some(x => x.sub === r.sub)).map(r => [r.sub, r.mrr])
    });
    expect(diff('2026-01-31', '2026-02-28')).toEqual({ gained: [['S-3', 8]], lost: [] });
    expect(diff('2026-02-28', '2026-03-31')).toEqual({ gained: [], lost: [['S-2', 10]] });
    expect(text('projektowanie')).toContain('przybywa S-3 (8 EUR), więc MRR rośnie z 28 do 36. W marcu ubywa S-2 (10 EUR), więc spada do 26');
  });
  it('miejsce logiki w czterech przypadkach jest takie jak w lekcji', () => {
    const places = section('gdzie-logika').flatMap(b => (b.type === 'p' ? [b.html.match(/^<b>Miejsce: ([^.]+)\.<\/b>/)?.[1]] : [])).filter(Boolean);
    expect(places).toEqual(modeling.placement.cases.map(c => ['hurtownia', 'warstwa semantyczna', 'raport'][c.correct]));
  });
  it('treść główna rozdziału jest krótsza od lekcji', () => {
    const main = wordCount({ ...chapter, keyPoints: [], glossary: [], misconceptions: [] });
    const strings: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') strings.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk({ ...modeling });
    const lessonWords = strings.join(' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    expect(main).toBeLessThan(lessonWords);
  });
});

describe('Knowledge Base: liczby w tekście rozdziału Snowflake Architecture & Performance wynikają z danych lekcji', () => {
  const id = 'snowflake-architecture-performance';
  const chapter = chapterById(id)!;
  const section = (sectionId: string) => chapter.sections.find(s => s.id === sectionId)!.blocks;
  const text = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'p' ? [b.html] : b.type === 'list' ? b.items : b.type === 'callout' ? b.html : [])).join(' ');
  const plain = (cell: string) => cell.replace(/<\/?b>/g, '');
  const tableBy = (sectionId: string, column: string, nth = 0) => {
    const found = section(sectionId).filter(b => b.type === 'table' && b.columns.includes(column))[nth];
    if (found?.type !== 'table') throw new Error(`brak tabeli z kolumną ${column}`);
    return found.rows.map(r => r.map(plain));
  };
  const code = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'code' ? [b.code] : []));
  const figureOf = <K extends KbFigure['kind']>(sectionId: string, kind: K) => {
    const found = section(sectionId).flatMap(b => (b.type === 'figure' ? [b.figure] : [])).find(f => f.kind === kind);
    if (!found) throw new Error(`brak ilustracji ${kind} w części ${sectionId}`);
    return found as Extract<KbFigure, { kind: K }>;
  };
  /** Zapytanie z pojedynczymi odstępami: rozdział łamie linie inaczej niż lekcja. */
  const flat = (q: string) => q.replace(/\s+/g, ' ').trim();
  const layout = (layoutId: string) => snow.prune.layouts.find(x => x.id === layoutId)!;
  const filter = (filterId: string) => snow.prune.filters.find(x => x.id === filterId)!;
  const scanned = (layoutId: string, filterId: string) => layout(layoutId).parts.filter(part => mustScan(part, filter(filterId))).length;
  const outcome = (w: string, a: string) => snow.scale.workloads.find(x => x.id === w)!.outcomes.find(o => o.action === a)!;
  const pl = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');

  it('trzy warstwy: zapytania są z lekcji, a wynik z cache nie używa warehouse\'u ani storage', () => {
    const op = (opId: string) => snow.layers.ops.find(o => o.id === opId)!;
    expect(code('trzy-warstwy')).toEqual([`${op('date').sql};`, `${op('cust').sql};`]);
    const stacks = figureOf('trzy-warstwy', 'stacks');
    expect(stacks.columns.map(c => c.label)).toEqual(['date', 'cust', 'repeat'].map(x => op(x).label));
    const idle = stacks.columns.map(c => c.layers.map(l => l.text === snow.layers.idle));
    expect(idle).toEqual(['date', 'cust', 'repeat'].map(x => [!op(x).services, !op(x).compute, !op(x).storage]));
    expect(idle).toEqual([[false, false, false], [false, false, false], [false, true, true]]);
    expect(text('trzy-warstwy')).toContain(op('meta').sql);
  });
  it('pruning po dacie: 1, 3 i 8 z 8 mikropartycji, a dla sześciu dni 2 i 4', () => {
    const f = figureOf('mikropartycje-pruning', 'partitions');
    expect(f.filter.range).toEqual(filter('day').range);
    expect(f.layouts.map(l => l.label)).toEqual(['load', 'churn', 'clustered'].map(x => layout(x).label));
    const counts = f.layouts.map(l => scannedParts(l.parts, f.filter.range).filter(Boolean).length);
    expect(counts).toEqual(['load', 'churn', 'clustered'].map(x => scanned(x, 'day')));
    expect(counts).toEqual([1, 3, 8]);
    for (const n of ['Czytana jest 1 z 8', 'mieści się już w 3 z 8', 'niczego nie wyklucza: 8 z 8']) expect(text('mikropartycje-pruning')).toContain(n);
    expect([scanned('load', 'range'), scanned('churn', 'range')]).toEqual([2, 4]);
    expect(text('mikropartycje-pruning')).toContain('czytane są 2 mikropartycje, w drugim 4');
    // Clustering powołuje się na te same liczby.
    expect(text('clustering')).toContain('zszedł z 8 mikropartycji do 1');
    expect(text('clustering')).toContain('trafiał w 3 mikropartycje zamiast w 1');
  });
  it('pruning po kliencie: 8 z 8 przy ładowaniu po dacie i 1 z 8 po uporządkowaniu po kliencie', () => {
    const found = section('mikropartycje-pruning').find(b => b.type === 'table' && b.columns[0] === 'Mikropartycja');
    if (found?.type !== 'table') throw new Error('brak tabeli zakresów customer_id');
    expect(found.columns.slice(1)).toEqual([layout('load').label, layout('clustered').label]);
    const ranges = found.rows.slice(0, -1);
    expect(ranges.length).toBe(8);
    // Pogrubiony zakres to mikropartycja, której model lekcji nie pozwala pominąć.
    for (const [col, layoutId] of [[1, 'load'], [2, 'clustered']] as const) {
      expect(ranges.map(r => r[col].startsWith('<b>'))).toEqual(layout(layoutId).parts.map(part => mustScan(part, filter('cust'))));
    }
    expect(found.rows.at(-1)!.map(plain)).toEqual(['Do przeczytania', `${scanned('load', 'cust')} z 8`, `${scanned('clustered', 'cust')} z 8`]);
    expect(found.rows.at(-1)!.map(plain).slice(1)).toEqual(['8 z 8', '1 z 8']);
    expect(plain(ranges[3][2])).toBe('3 751 – 5 000');
  });
  it('clustering: trzy decyzje są takie jak w lekcji', () => {
    const decisions = section('clustering').flatMap(b => (b.type === 'p' ? [b.html.match(/^<b>Decyzja: ([^.]+)\.<\/b>/)?.[1]] : [])).filter(Boolean);
    expect(decisions).toEqual(snow.clustering.cases.map(c => c.options[c.correct].toLowerCase()));
    expect(decisions).toEqual(['opłaca się rozważyć', 'to strata kredytów', 'to strata kredytów']);
  });
  it('cache: źródło odpowiedzi w kolejnych krokach zgadza się z regułami lekcji', () => {
    const o = snow.cache.outcomes;
    expect(tableBy('cache', 'Skąd odpowiedź').map(r => r[1])).toEqual([o.cold.source, o.resultHit.source, o.localHit.source, '–', o.resultHit.source, '–', o.remote.source]);
    expect(text('cache')).toContain(snow.cache.queryA);
  });
  it('Query Profile: statystyki czterech scenariuszy są z lekcji, a join oddaje 80 razy więcej wierszy', () => {
    for (const [i, c] of snow.profiles.cases.entries()) expect(tableBy('query-profile', 'Statystyka', i)).toEqual(c.stats.map(s => [s.name.replace(' → ', ' i '), s.value.replace(' → ', ' i ')]));
    const value = (stat: string) => {
      const [n, unit] = snow.profiles.cases.find(c => c.id === 'join')!.stats.find(s => s.name.includes(stat))!.value.split(' ');
      return +n.replace(',', '.') * { mln: 1e6, mld: 1e9 }[unit as 'mln' | 'mld'];
    };
    expect(value('wyjściu') / value('(lewa)')).toBe(80);
    expect(text('query-profile')).toContain('Join oddaje 80 razy więcej wierszy');
    expect(flat(code('query-profile')[0])).toBe(flat(snow.profiles.lines.map(l => l.code).join(' ')));
    // Większy warehouse jako pierwszy krok pada tylko w scenariuszu spillingu.
    const first = section('query-profile').flatMap(b => (b.type === 'p' && b.html.startsWith('Pierwszy krok:') ? [b.html] : []));
    expect(first.map(t => /^Pierwszy krok: przetestować większy warehouse/.test(t))).toEqual(snow.profiles.cases.map(c => c.id === 'spill'));
  });
  it('skalowanie: kredyty 4 / 2,67 / 4 oraz 0,2 / 0,8 / 0,2 i rachunek 5,33', () => {
    for (const [i, w] of ['heavy', 'many'].entries()) {
      expect(tableBy('skalowanie', 'Kredyty', i)).toEqual(snow.scale.actions.map(a => {
        const o = outcome(w, a.id);
        return [a.label.replace(' → ', ' na '), `${o.clusters} × ${o.size}`, `${o.minutes} min`, pl(credits(o))];
      }));
    }
    expect(tableBy('skalowanie', 'Kredyty', 0).map(r => r[3])).toEqual(['4', '2,67', '4']);
    expect(tableBy('skalowanie', 'Kredyty', 1).map(r => r[3])).toEqual(['0,2', '0,8', '0,2']);
    const lanes = figureOf('skalowanie', 'lanes');
    expect(lanes.lanes.map(l => l.steps.map(s => s.where))).toEqual([['8 działa, 16 czeka', '8 działa, 8 czeka', '8 działa, nikt nie czeka'], ['24 działają, nikt nie czeka']]);
    expect(lanes.lanes.map(l => l.steps.length)).toEqual([outcome('many', 'none').minutes, outcome('many', 'out').minutes]);
    expect(pl((8 * 40) / 60)).toBe('5,33');
    expect(pl((16 * 20) / 60)).toBe('5,33');
    expect(text('skalowanie')).toContain('Large to 8 kredytów na godzinę przez 40 minut, czyli 5,33 kredytu. X-Large to 16 przez 20 minut, czyli też 5,33');
    expect(text('skalowanie')).toContain(snow.scale.sizes.map(([size, rate]) => `${size} ${rate}`).join(', '));
    expect(outcome('heavy', 'none').minutes / outcome('heavy', 'up').minutes).toBe(6);
    expect(outcome('heavy', 'up').rate / outcome('heavy', 'none').rate).toBe(4);
  });
  it('metoda: trzy liczby z projektu i żadnej konfiguracji ani oszczędności', () => {
    const study = text('metoda-strojenia');
    for (const n of ['96 godzin danych', '128 minut', '30 minut']) expect(study).toContain(n);
    expect(study).not.toMatch(/X-Small|Small|Medium|Large|%/);
    expect(section('metoda-strojenia').find(b => b.type === 'list' && b.ordered)).toMatchObject({ items: { length: snow.caseStudy.steps.length } });
  });
  it('koszty: resource monitor widzi dwa źródła z sześciu, budżet nie widzi tylko storage', () => {
    const rows = tableBy('koszty', snow.cost.columns.monitor);
    expect(rows).toEqual(snow.cost.items.map(x => [x.label, x.monitor ? 'widzi' : 'nie widzi', x.budget ? 'widzi' : 'nie widzi']));
    expect(rows.filter(r => r[1] === 'widzi').length).toBe(2);
    expect(rows.filter(r => r[2] === 'nie widzi').map(r => r[0])).toEqual([snow.cost.items.find(x => x.id === 'storage')!.label]);
  });
  it('stream: wersje, offset i liczba rekordów w kolejnych krokach', () => {
    const rows = tableBy('streams-tasks', snow.stream.labels.offset);
    expect(rows.map(r => r.slice(1))).toEqual([
      ['v2', 'v1', '1'],
      ['v3', 'v1', '3'],
      ['v4', 'v1', '3'],
      ['v4', 'v1', '3'],
      ['v4', 'v4', '0'],
      ['v4', 'v4', '0, uruchomienie pominięte']
    ]);
    expect(flat(code('streams-tasks').join(' '))).toBe(flat(snow.stream.lines.map(l => l.code).join(' ')));
  });
  it('retencja: 8 dni, najwyżej 97 dni i najwyżej 1 dzień płatnego storage', () => {
    expect(tableBy('time-travel-fail-safe', 'Fail-safe')).toEqual([
      ['Permanent, 1 dzień', '1 dzień', '7 dni', '8 dni'],
      ['Permanent, 90 dni', '90 dni', '7 dni', 'najwyżej 97 dni'],
      ['Transient', 'najwyżej 1 dzień', 'brak', 'najwyżej 1 dzień']
    ]);
    expect(snow.history.types.map(t => t.travel + t.failsafe)).toEqual([8, 97, 1]);
    const lanes = figureOf('time-travel-fail-safe', 'lanes');
    expect(lanes.lanes.map(l => l.label)).toEqual(snow.history.types.map(t => t.label));
    expect(lanes.lanes.map(l => l.steps.map(s => s.name))).toEqual(snow.history.types.map(t => ['Time Travel', ...(t.failsafe ? ['Fail-safe'] : []), 'Usunięte']));
    expect(text('time-travel-fail-safe')).toContain('kosztuje przez 8 dni, a przy 90 dniach Time Travel przez 97');
  });
  it('klony: 4, 5 i 6 mikropartycji w storage', () => {
    const rows = tableBy('klony', 'Mikropartycje w storage');
    expect(rows).toEqual(snow.history.steps.map(s => [s.label, s.source.join(', '), s.clone.join(', '), String(new Set([...s.source, ...s.clone]).size)]));
    expect(rows.map(r => r[3])).toEqual(['4', '5', '6']);
  });
  it('role: każda rola w gałęzi dziedziczy role narysowane pod nią', () => {
    const stacks = figureOf('role', 'stacks');
    const ids = stacks.columns.map(c => c.layers.map(l => snow.access.roles.find(r => r.label === l.name.replace(/\u200b/g, ''))!.id));
    expect(ids).toEqual([['sysadmin', 'analyst', 'sales_read'], ['sysadmin', 'engineer', 'sales_write', 'sales_read']]);
    for (const branch of ids) branch.forEach((roleId, i) => expect(inherited(roleId).map(r => r.id), roleId).toEqual(expect.arrayContaining(branch.slice(i + 1))));
    // Zdanie o tym, kto czyta schemat SALES, wymienia dokładnie role dziedziczące SALES_READ.
    const readers = snow.access.roles.filter(r => inherited(r.id).some(x => x.id === 'sales_read')).map(r => r.label).sort();
    expect(readers).toEqual(['ANALYST', 'DATA_ENGINEER', 'SALES_WRITE', 'SYSADMIN']);
    for (const label of readers) expect(text('role')).toContain(`<code>${label}</code>`);
  });
  it('nie używa strzałek, których nie ma w czcionkach osadzanych w PDF', () => {
    expect(JSON.stringify(chapter)).not.toMatch(/[→←↔⇒]/);
  });
  it('tabele izolacji i porównania są tabelami lekcji', () => {
    expect(tableBy('izolacja-sharing', snow.access.tenantColumns[0])).toEqual(snow.access.tenants);
    expect(tableBy('porownanie', snow.interview.compareColumns[1])).toEqual(snow.interview.compare);
  });
  it('treść główna rozdziału jest krótsza od lekcji', () => {
    const main = wordCount({ ...chapter, keyPoints: [], glossary: [], misconceptions: [] });
    const strings: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'string') strings.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk({ ...snow });
    const lessonWords = strings.join(' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    expect(main).toBeLessThan(lessonWords);
  });
});

describe('Knowledge Base: rozdział Databricks Platform & Delta Lake po przebudowie dydaktycznej', () => {
  const id = 'databricks-platform-delta-lake';
  const chapter = chapterById(id)!;
  const section = (sectionId: string) => chapter.sections.find(s => s.id === sectionId)!.blocks;
  const text = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'p' ? [b.html] : b.type === 'list' ? b.items : b.type === 'callout' ? b.html : [])).join(' ');
  const plain = (cell: string) => cell.replace(/<\/?(b|code)>/g, '');
  const tableBy = (sectionId: string, column: string) => {
    const found = section(sectionId).find(b => b.type === 'table' && b.columns.includes(column));
    if (found?.type !== 'table') throw new Error(`brak tabeli z kolumną ${column}`);
    return found.rows.map(r => r.map(plain));
  };
  const minis = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'tables' ? b.tables : []));
  const code = (sectionId: string, lang?: string) => section(sectionId).flatMap(b => (b.type === 'code' && (!lang || b.lang === lang) ? [b.code] : []));
  const figuresOf = <K extends KbFigure['kind']>(sectionId: string, kind: K) =>
    section(sectionId).flatMap(b => (b.type === 'figure' && b.figure.kind === kind ? [b.figure as Extract<KbFigure, { kind: K }>] : []));
  const whole = JSON.stringify(chapter);
  const partOf = (sectionId: string) => chapter.sections.findIndex(s => s.id === sectionId) + 1;
  /** Niezależne od rozdziału odtworzenie logu: lista plików po commitach od 0 do `version`. */
  const replay = (version: number, log = shop.commits) => {
    const live = new Map<string, shop.DataFile>();
    for (const c of log) {
      if (c.version > version) continue;
      c.remove.forEach(path => live.delete(path));
      c.add.forEach(file => live.set(file.path, file));
    }
    return [...live.values()];
  };

  it('kolejność części jest taka jak w example.ts, a odsyłacze „część N” wskazują istniejące części', () => {
    expect(chapter.sections.map(s => s.id)).toEqual([...shop.ORDER]);
    const refs = [...whole.matchAll(/częś(?:ć|ci|ciach) (\d+)(?:(?:–|, | i )(\d+))?/g)].flatMap(m => [m[1], m[2]].filter(Boolean).map(Number));
    expect(refs.length).toBeGreaterThan(40);
    for (const n of refs) expect(n >= 1 && n <= chapter.sections.length, `część ${n}`).toBe(true);
    // Wstęp obiecuje trzy bloki: mapę, tabelę od środka i platformę.
    expect(chapter.lead.join(' ')).toContain(`części ${partOf('katalog-plikow')}–${partOf('data-skipping-clustering')}`);
    expect(chapter.lead.join(' ')).toContain(`części ${partOf('control-compute-storage')}–${partOf('wybor-platformy')}`);
  });
  it('mapa: siedem elementów, pipeline w sześciu krokach i nagrania, które zostają plikami', () => {
    expect(tableBy('platforma', 'Element').map(r => r[0])).toEqual(['Object storage', 'Parquet', 'Delta Lake', 'Apache Spark', 'Compute', 'Unity Catalog', 'Databricks']);
    const lane = figuresOf('platforma', 'lanes')[0].lanes[0];
    expect(lane.steps.map(s => s.name)).toEqual(['Plik JSON', 'orders_bronze', 'orders', 'revenue_daily', 'SQL warehouse', 'Dashboard']);
    expect(tableBy('platforma', 'Krok').length).toBe(lane.steps.length);
    const recordings = minis('platforma')[0];
    expect(recordings.name).toBe('call_recordings');
    expect(recordings.rows).toEqual(shop.recordings.rows);
    expect(text('platforma')).toMatch(/MP3.*zostają plikami.*wolumenie<\/b> Unity Catalog/);
    expect(text('platforma')).toContain(`${shop.recordings.volumePath}/${shop.recordings.rows[0][1]}`);
    expect(text('platforma')).toContain('Parquet to <b>format pliku</b>. Delta Lake to <b>format tabeli</b>');
  });
  it('przerwany job: katalog pokazuje 1200 zamówień, lista 1000, a miało być 1400', () => {
    const sum = (files: { rows: number }[]) => files.reduce((n, f) => n + f.rows, 0);
    const before = sum(shop.crash.before);
    const done = shop.crash.planned.filter(f => f.written);
    expect([before, before + sum(done), before + sum(shop.crash.planned)]).toEqual([1000, 1200, 1400]);
    const stacks = figuresOf('katalog-plikow', 'stacks')[0];
    expect(stacks.columns.map(c => c.label)).toEqual(['Czytanie katalogu: raport pokazuje 1200', 'Czytanie listy: raport pokazuje 1000']);
    // Oba sposoby czytania widzą te same cztery pliki. Różni je tylko to, które pliki należą do tabeli.
    for (const column of stacks.columns) expect(column.layers.map(l => l.name)).toEqual([...shop.crash.before, ...done].map(f => f.name));
    expect(stacks.columns.map(c => c.layers.filter(l => l.text.endsWith('czytany')).length)).toEqual([4, 2]);
    for (const n of ['Raport pokaże 1200 zamówień', 'przed jobem było 1000, po nim miało być 1400', 'pokazuje 1000 zamówień', 'dopisać 400 zamówień w 4 plikach po 100']) expect(text('katalog-plikow')).toContain(n);
    expect(code('katalog-plikow', 'plan')[1]).toContain('part-0005 i part-0006: nie powstały');
    // Cztery sytuacje z tekstu mają swoje wiersze w tabeli i odsyłają do właściwych części.
    expect(tableBy('katalog-plikow', 'Sytuacja').map(r => r[3])).toEqual([
      `część ${partOf('log-transakcyjny')}`,
      `części ${partOf('log-transakcyjny')} i ${partOf('checkpoint-deletion-vectors')}`,
      `część ${partOf('rownolegle-zapisy')}`,
      `część ${partOf('time-travel-vacuum')}`
    ]);
  });
  it('log: akcje, lista plików i liczba wierszy w każdej wersji wynikają z odtworzenia commitów', () => {
    const rows = tableBy('log-transakcyjny', 'Akcje w commicie');
    expect(rows).toEqual(shop.commits.map(c => {
      const files = replay(c.version);
      const actions = [...c.add.map(f => `add ${f.path}`), ...c.remove.map(path => `remove ${path}`)].join(', ');
      return [`${c.version}: ${c.operation}`, actions, files.map(f => f.path).join(', '), String(files.flatMap(f => f.rows).length)];
    }));
    expect(rows.map(r => r[2])).toEqual(['part-a', 'part-a, part-b', 'part-b, part-c', 'part-c, part-d']);
    expect(rows.map(r => r[3])).toEqual(['3', '5', '5', '4']);
    expect(minis('log-transakcyjny')[0].rows).toEqual([['1', 'Ala', 'new', '120'], ['2', 'Borys', 'new', '80'], ['3', 'Celina', 'paid', '200']]);
    expect(text('log-transakcyjny')).toContain('tabela ma 4 wiersze w 2 plikach, a w katalogu leżą 4 pliki danych');
    // Każda operacja z tabeli ma w tekście swoje polecenie SQL, a katalog na końcu ma cztery wpisy logu.
    expect(code('log-transakcyjny', 'sql').map(c => c.split(' ')[0])).toEqual(['INSERT', 'UPDATE', 'DELETE']);
    const listing = code('log-transakcyjny', 'plan').at(-1)!;
    for (const c of shop.commits) expect(listing).toContain(`${String(c.version).padStart(20, '0')}.json`);
    expect(listing).toContain('part-a.parquet   zdjęty z listy w wersji 2');
    expect(listing).toContain('part-d.parquet   należy do tabeli');
    // Ilustracja UPDATE: przed zmianą dwa pliki na liście, po zmianie part-a leży w katalogu poza listą.
    const [before, after] = figuresOf('log-transakcyjny', 'stacks')[0].columns;
    expect(before.layers.map(l => l.name)).toEqual(replay(1).map(f => f.path));
    expect(after.layers.filter(l => l.text.includes('na liście')).map(l => l.name)).toEqual(replay(2).map(f => f.path));
    expect(after.layers.find(l => l.name === 'part-a')!.text).toBe('leży w katalogu, zdjęty z listy');
  });
  it('checkpoint i deletion vectors: 13 plików logu kontra 3 oraz 3 zapisane wiersze kontra 1', () => {
    const [log, vectors] = figuresOf('checkpoint-deletion-vectors', 'stacks');
    expect([shop.checkpoint.lastCommit + 1, 1 + shop.checkpoint.lastCommit - shop.checkpoint.checkpointAt]).toEqual([13, 3]);
    expect(log.columns.map(c => c.label)).toEqual(['Bez checkpointu: 13 plików do przeczytania', 'Z checkpointem: 3 pliki do przeczytania']);
    expect(log.columns[1].layers.filter(l => l.text.endsWith('czytane') || l.text.endsWith('czytany')).length).toBe(2);
    expect(vectors.columns.map(c => c.label)).toEqual(['Bez deletion vectors: zapisane 3 wiersze', 'Z deletion vectors: zapisany 1 wiersz']);
    expect(shop.commits[2].add[0].rows.length).toBe(3);
    expect(vectors.columns[1].layers.map(l => l.name)).toEqual(['part-a', 'wektor', 'part-c']);
    // Analogia z zeszytem stoi przed nazwą mechanizmu, a szczegóły techniczne dopiero w ramce.
    const prose = text('checkpoint-deletion-vectors');
    expect(prose.indexOf('10 000 wpisów')).toBeLessThan(prose.indexOf('<b>checkpoint</b>'));
    expect(prose.indexOf('<b>checkpoint</b>')).toBeLessThan(prose.indexOf('_last_checkpoint'));
    expect(prose.indexOf('karteczkę')).toBeLessThan(prose.indexOf('<b>deletion vectors</b>'));
    // To, czy wektory w ogóle działają na tabeli, jest w głównym toku, a nie tylko w ramce.
    expect(section('checkpoint-deletion-vectors').some(b => b.type === 'p' && b.html.includes('Deletion vectors to opcja tabeli'))).toBe(true);
  });
  it('równoległe zapisy: cztery pary operacji, a oba joby walczą o commit 4', () => {
    const rows = tableBy('rownolegle-zapisy', 'Wynik');
    expect(rows.map(r => r[0])).toEqual(shop.conflicts.map(c => c.pair));
    expect(rows.map(r => r[2].startsWith('Bez konfliktu'))).toEqual([true, false, true, true]);
    expect(rows.map(r => r[2].startsWith('Konflikt'))).toEqual(shop.conflicts.map(c => !c.ok));
    const lanes = figuresOf('rownolegle-zapisy', 'lanes')[0];
    expect(shop.commits.at(-1)!.version).toBe(3);
    expect(lanes.lanes.map(l => l.steps.find(s => s.hot)!.where)).toEqual(['zapisuje numer 4', 'numer 4 jest zajęty']);
    expect(lanes.lanes.map(l => l.steps[0].where)).toEqual(['wersja 3', 'wersja 3']);
    for (const lane of lanes.lanes) expect(lane.steps.length).toBe(3);
    expect(tableBy('rownolegle-zapisy', 'Litera').map(r => r[0])).toEqual(['Atomicity', 'Consistency', 'Isolation', 'Durability']);
    expect(tableBy('rownolegle-zapisy', 'Wyjątek').length).toBe(6);
  });
  it('MERGE: wynik dwóch klauzul, powtórka bez zmian, duplikat klucza i trzecia klauzula', () => {
    const { target, source, duplicate } = shop.merge;
    expect(tableBy('merge', 'Co się stało')).toEqual([
      ['1', 'Ala', 'silver', 'bez zmian'],
      ['2', 'Borys', 'silver', 'zmieniony, było: gold'],
      ['3', 'Celina', 'bronze', 'bez zmian'],
      ['4', 'Daria', 'gold', 'zmieniony, było: bronze'],
      ['5', 'Emil', 'bronze', 'wstawiony']
    ]);
    expect(minis('merge').map(t => t.rows.length)).toEqual([target.length, source.length]);
    // Ta sama paczka drugi raz: nic nie jest zmieniane ani wstawiane.
    expect(tableBy('merge', 'Uruchomienie').map(r => r.slice(1))).toEqual([['2', '1'], ['0', '0']]);
    const first = shop.runMerge(target, source);
    const again = shop.runMerge(first.rows.map(({ id, name, tier, updatedAt }) => ({ id, name, tier, updatedAt })), source);
    expect([first.updated, first.inserted, again.updated, again.inserted]).toEqual([2, 1, 0, 0]);
    expect(again.rows.map(r => r.tier)).toEqual(first.rows.map(r => r.tier));
    expect(shop.runMerge(target, [...source, duplicate]).ambiguous).toBe(true);
    expect(shop.runMerge(target, source).ambiguous).toBe(false);
    expect(text('merge')).toContain(`<code>id = ${duplicate.id}</code>`);
    expect(target.filter(t => !source.some(s => s.id === t.id)).map(t => t.name)).toEqual(['Ala', 'Celina']);
    expect(text('merge')).toContain('skasowałaby wiersze klientów o imionach Ala i Celina');
    expect(code('merge', 'sql')[0]).toContain('AND s.updated_at > t.updated_at');
  });
  it('schemat: cztery wyniki dla dwóch paczek i dwóch trybów', () => {
    expect(tableBy('schemat', 'Tryb zapisu').map(r => r.slice(2))).toEqual([['Zapis przechodzi', '4'], ['Zapis przechodzi', '4'], ['Zapis odrzucony', '4'], ['Zapis przechodzi', '5']]);
    expect(shop.schemaOutcome(shop.schema.batches[1].columns, true).columns.at(-1)).toBe('channel');
    expect(code('schemat', 'python')[0]).toContain('.option("mergeSchema", "true")');
  });
  it('time travel: status wersji w dniach 9 i 40, plik usuwany przez VACUUM i koszt retencji', () => {
    expect(shop.retention).toEqual({ fileDays: 7, logDays: 30 });
    expect(tableBy('time-travel-vacuum', 'Dzień 40')).toEqual([
      ['0 (dzień 0)', 'poza oknem', 'pliki usunięte', 'log usunięty'],
      ['1 (dzień 1)', 'poza oknem', 'pliki usunięte', 'log usunięty'],
      ['2 (dzień 2)', 'dostępna', 'dostępna', 'log usunięty'],
      ['3 (dzień 3)', 'bieżąca', 'bieżąca', 'bieżąca']
    ]);
    // Podpis tabeli: dnia 5 wszystkie starsze wersje są dostępne, z VACUUM i bez.
    for (const c of shop.commits.slice(0, -1)) for (const vacuum of [false, true]) expect(shop.versionStatus(c.version, 5, vacuum)).toBe('dostępna');
    // Dnia 9 VACUUM kasuje tylko part-a, którego potrzebują wersje 0 i 1.
    expect(shop.vacuumedOn(9)).toEqual(['part-a']);
    expect(shop.commits.filter(c => replay(c.version).some(f => f.path === 'part-a')).map(c => c.version)).toEqual([0, 1]);
    expect(text('time-travel-vacuum')).toContain('VACUUM skasował plik <code>part-a</code>, którego potrzebują wersje 0 i 1');
    // VERSION AS OF 1 pokazuje pięć wierszy, w tym usunięte później zamówienie Emila.
    expect(minis('time-travel-vacuum')[0].rows.map(r => r[1])).toEqual(['Ala', 'Borys', 'Celina', 'Daria', 'Emil']);
    expect(minis('time-travel-vacuum')[0].rows[1][2]).toBe('new');
    expect(tableBy('time-travel-vacuum', 'Stare pliki w magazynie')).toEqual([['7 dni', '140 GB', '240 GB'], ['30 dni', '600 GB', '700 GB']]);
    expect([100 * 0.2 * 7, 100 * 0.2 * 30]).toEqual([140, 600]);
    for (const n of ['domyślnie 7 dni', 'domyślnie 30 dni', '<code>VACUUM orders RETAIN 0 HOURS</code>']) expect(text('time-travel-vacuum')).toContain(n);
    const timeline = figuresOf('time-travel-vacuum', 'lanes')[0].lanes[0].steps;
    expect(timeline.map(s => s.name)).toEqual(['Dzień 0', 'Dzień 1', 'Dzień 2', 'Dzień 3', 'Dzień 9', 'Dzień 40']);
    expect(timeline.filter(s => s.hot).map(s => s.where)).toEqual(['wersja 3: DELETE']);
  });
  it('kompaktowanie: orders z 2 plików do 1 bez zmiany wierszy oraz 24, 25 i 1 plik, czyli 120, 240 i 120 MB', () => {
    const log = [...shop.commits, shop.optimizeCommit];
    expect(tableBy('male-pliki-optimize', 'Wersja')).toEqual([['Przed OPTIMIZE', 'part-c, part-d', '4', '3'], ['Po OPTIMIZE', 'part-e', '4', '4']]);
    expect(replay(4, log).map(f => f.path)).toEqual(['part-e']);
    expect(replay(4, log).flatMap(f => f.rows).map(r => r.id).sort()).toEqual(replay(3).flatMap(f => f.rows).map(r => r.id).sort());
    expect(tableBy('male-pliki-optimize', 'Dane w magazynie').map(r => r.slice(1))).toEqual([['24', '24', '120 MB'], ['1', '25', '240 MB'], ['1', '1', '120 MB']]);
    expect(shop.compaction.smallFiles * shop.compaction.smallMb).toBe(120);
    expect(text('male-pliki-optimize')).toContain('tabela ma 24 pliki po 5 MB');
    expect(text('male-pliki-optimize')).toContain('z 120 do 240 MB');
  });
  it('data skipping: filtr po kliencie 417 otwiera 4 z 4 plików bez układu i 1 z 4 po CLUSTER BY', () => {
    const f = figuresOf('data-skipping-clustering', 'partitions')[0];
    expect(f.filter.range).toEqual([417, 417]);
    expect(f.layouts.map(l => scannedParts(l.parts, f.filter.range).filter(Boolean).length)).toEqual([4, 1]);
    expect(code('data-skipping-clustering', 'sql')[0]).toContain('WHERE customer_id = 417');
    for (const n of ['trzeba otworzyć 4 z 4', 'Trzy pliki odpadają', 'Zostaje 1 z 4']) expect(text('data-skipping-clustering')).toContain(n);
    expect(tableBy('data-skipping-clustering', 'Sposób').map(r => r[0])).toEqual(['Liquid clustering', 'Partycjonowanie', 'Z-ordering']);
  });
  it('platforma: trzy role na dwóch kontach, cztery rodzaje pracy i to, co analityk przeczyta', () => {
    expect(tableBy('control-compute-storage', 'Rola').map(r => [r[1], r[2].split(':')[0]])).toEqual([['Cloud services', 'Control plane'], ['Virtual warehouses', 'Compute plane'], ['Database storage', 'Storage']]);
    const [databricks, you] = figuresOf('control-compute-storage', 'clusters')[0].panels;
    expect(databricks.nodes.map(n => n.name)).toEqual(['Control plane', 'Serverless compute plane']);
    expect(you.nodes.map(n => n.name)).toEqual(['Classic compute plane']);
    expect(you.shared).toContain('Storage');
    expect(databricks.shared).toBeUndefined();
    expect(tableBy('compute', 'Compute').length).toBe(4);
    // Reguła odczytu policzona tutaj niezależnie: SELECT obejmuje obiekt, a USE jest tylko na schemacie sales.
    const read = (covers: (t: { schema: string; name: string }) => boolean, use: boolean) =>
      shop.uc.tables.filter(t => covers(t) && use && t.schema === 'sales').map(t => t.name).join(', ') || 'nic';
    expect(tableBy('unity-catalog', 'Analityk przeczyta')).toEqual([
      ['katalogu prod', 'tak', read(() => true, true)],
      ['schemacie prod.sales', 'tak', read(t => t.schema === 'sales', true)],
      ['tabeli prod.sales.orders', 'tak', read(t => t.schema === 'sales' && t.name === 'orders', true)],
      ['katalogu prod', 'nie', read(() => true, false)]
    ]);
    expect(tableBy('unity-catalog', 'Analityk przeczyta').map(r => r[2])).toEqual(['orders, customers', 'orders, customers', 'orders', 'nic']);
    const path = figuresOf('unity-catalog', 'path')[0];
    expect(path.steps.map(s => s.options)).toEqual([['prod'], ['sales', 'finance', 'support'], ['orders', 'customers', 'landing (wolumen)']]);
    expect(path.steps.map(s => s.options[s.pick])).toEqual(['prod', 'sales', 'orders']);
    expect(code('unity-catalog', 'sql')[0].match(/GRANT/g)!.length).toBe(3);
  });
  it('Change Data Feed: trzy wiersze zmian wynikają z commitów 2 i 3, a zakres jest domknięty', () => {
    expect(tableBy('change-data-feed', '_change_type')).toEqual([
      ['2, Borys, new, 80', 'update_preimage', '2'],
      ['2, Borys, paid, 80', 'update_postimage', '2'],
      ['5, Emil, new, 310', 'delete', '3']
    ]);
    expect(shop.changesAt(1).map(c => [c.row.id, c.type])).toEqual([[4, 'insert'], [5, 'insert']]);
    expect(code('change-data-feed', 'sql')[0]).toContain(`table_changes('orders', 2, 3)`);
    const prose = text('change-data-feed');
    expect(prose).toContain('po przetworzeniu wersji od 2 do 3 następny odczyt zaczyna się od wersji 4');
    expect(prose).toContain('Start od 3 zastosowałby commit 3 drugi raz');
    for (const type of ['insert', 'update_postimage', 'delete', 'update_preimage']) expect(prose).toContain(`<code>${type}</code>`);
  });
  it('pipeline: składnia z dokumentacji, trzy warstwy i jedna noc w czternastu krokach', () => {
    const sql = code('lakeflow', 'sql').join('\n');
    for (const piece of ['AS SELECT * FROM STREAM read_files(', '"/Volumes/prod/sales/landing/orders"', 'format => "json"', 'ON VIOLATION DROP ROW', 'CREATE FLOW orders_upsert AS AUTO CDC INTO', 'KEYS (id)', 'SEQUENCE BY updated_at', 'STORED AS SCD TYPE 1', 'CREATE OR REFRESH MATERIALIZED VIEW']) {
      expect(sql).toContain(piece);
    }
    expect(tableBy('lakeflow', 'Warstwa').map(r => [r[0], r[2]])).toEqual([['Bronze', 'orders_bronze'], ['Silver', 'orders'], ['Gold', 'revenue_daily']]);
    // Każda tabela z kodu pipeline'u jest na ilustracji całego pipeline'u.
    const night = figuresOf('bundles-cicd', 'lanes')[0].lanes[0].steps.map(s => s.name);
    for (const name of ['orders_bronze', 'orders_valid', 'orders', 'revenue_daily']) expect(night).toContain(name);
    const recap = tableBy('bundles-cicd', 'Mechanizm');
    expect(recap.length).toBe(14);
    // Podsumowanie odsyła do każdej części o tabeli Delta i o platformie, z których korzysta pipeline.
    const cited = new Set(recap.flatMap(r => [...r[2].matchAll(/\d+/g)].map(m => Number(m[0]))));
    for (const sectionId of ['platforma', 'log-transakcyjny', 'rownolegle-zapisy', 'merge', 'time-travel-vacuum', 'male-pliki-optimize', 'data-skipping-clustering', 'compute', 'unity-catalog', 'change-data-feed', 'lakeflow', 'bundles-cicd']) {
      expect(cited.has(partOf(sectionId)), sectionId).toBe(true);
    }
    expect(code('bundles-cicd', 'yaml')[0]).toContain('service_principal_name');
  });
  it('porównanie: jedenaście analogii z zakończeniem, siedem nazw Microsoft i cztery rekomendacje', () => {
    const analogies = tableBy('wybor-platformy', 'Gdzie analogia się kończy');
    expect(analogies.map(r => r[0])).toEqual([
      'Mikropartycje', 'Pruning', 'Automatic Clustering', 'Time Travel i Fail-safe', 'Streams', 'Tasks', 'Virtual warehouses', 'Baza, schemat, tabela', 'Role i granty',
      'Modele incremental w dbt', 'Projekt dbt'
    ]);
    for (const row of analogies) expect(row[2].length, row[0]).toBeGreaterThan(20);
    const names = section('microsoft').flatMap(b => (b.type === 'p' ? [b.html.match(/^<b>([^<]+)<\/b>/)?.[1]] : [])).filter(Boolean);
    expect(names).toEqual(['ADLS Gen2', 'Azure Data Factory', 'Azure Databricks', 'Microsoft Fabric', 'OneLake', 'Fabric Lakehouse i Warehouse', 'Power BI semantic model']);
    const picks = section('wybor-platformy').flatMap(b => (b.type === 'p' ? [b.html.match(/^<b>Rekomendacja: (.+?)\.<\/b>/)?.[1]] : [])).filter(Boolean);
    expect(picks).toEqual(['Snowflake', 'Databricks', 'Microsoft Fabric', 'nie migrować']);
  });
  it('wersje Databricks Runtime stoją tylko w tabeli wersji w ostatniej części', () => {
    expect(tableBy('wybor-platformy', 'Od wersji Databricks Runtime')).toEqual(versions.map(v => [v.feature, v.since, String(partOf(v.where))]));
    expect(versions.length).toBe(15);
    const numbered = /\d{2}\.\d( LTS)?|Runtime \d/;
    for (const s of chapter.sections.filter(x => x.id !== 'wybor-platformy')) expect(JSON.stringify(s), s.id).not.toMatch(numbered);
    expect(JSON.stringify([chapter.lead, chapter.keyPoints, chapter.glossary, chapter.misconceptions])).not.toMatch(numbered);
    // Każda część, która odkłada numer wersji na później, wskazuje tabelę wersji.
    for (const sectionId of new Set(versions.map(v => v.where))) {
      if (sectionId !== 'wybor-platformy') expect(JSON.stringify(section(sectionId)), sectionId).toContain(`w części ${partOf('wybor-platformy')}`);
    }
  });
  it('każdy most do Snowflake albo dbt mówi, gdzie analogia się kończy', () => {
    const bridges = chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'callout' && b.tone === 'known' ? [b] : []));
    expect(bridges.length).toBeGreaterThanOrEqual(15);
    for (const bridge of bridges) {
      expect(bridge.html.length, bridge.title).toBeGreaterThanOrEqual(2);
      expect(bridge.html.slice(1).join(' '), bridge.html[0].slice(0, 50)).toMatch(/analogi|Różnica/i);
    }
  });
  it('ma ilustrację albo tabelę w każdej części i kod w trzech językach', () => {
    for (const s of chapter.sections) expect(s.blocks.some(b => b.type === 'figure' || b.type === 'table' || b.type === 'tables'), s.id).toBe(true);
    const langs = new Set(chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'code' ? [b.lang] : [])));
    for (const lang of ['sql', 'python', 'yaml', 'plan']) expect(langs.has(lang as 'sql')).toBe(true);
  });
  it('poprawki po przeglądzie PR #37 zostały: koszt MERGE, blokady, deletion vectors i PURGE', () => {
    // 10 wierszy nie może leżeć w 500 plikach. Przykład mówi o 500 wierszach, każdy w innym pliku.
    expect(text('merge')).toContain('paczka zmienia 500 wierszy, a każdy leży w innym pliku');
    expect(text('merge')).not.toMatch(/10 wierszy/);
    for (const gone of ['Nie ma serwera, który mógłby trzymać blokadę', 'Blokad nie ma.', 'zapisuje znacznik obok pliku', 'nadal jest konfliktem']) expect(whole).not.toContain(gone);
    for (const kept of ['REORG TABLE … APPLY (PURGE)', 'mutual exclusion', 'UPDATE</b> robi dwie rzeczy: unieważnia starą wersję wiersza i zapisuje nową do nowego pliku danych', 'Te warunki to rozumowanie projektowe', 'Te cztery kroki to rozumowanie projektowe']) {
      expect(whole).toContain(kept);
    }
  });
  it('nowe źródła przebudowy są na liście, a temat nadal nie udaje pomiarów', () => {
    const urls = chapter.sources.map(s => s.url);
    for (const url of ['https://docs.databricks.com/aws/en/lakehouse/medallion', 'https://docs.databricks.com/aws/en/ldp/cdc', 'https://docs.databricks.com/aws/en/ingestion/cloud-object-storage/auto-loader/', 'https://docs.getdbt.com/docs/build/incremental-models', 'https://parquet.apache.org/docs/overview/']) {
      expect(urls).toContain(url);
    }
    expect(chapter.sourcesNote).toContain('żadna liczba w rozdziale nie jest pomiarem');
    expect(whole).not.toMatch(/zmierzy|pomiar wykazał/);
    // Tabele z wymyślonymi liczbami są podpisane jako ilustracje.
    for (const [sectionId, column] of [['log-transakcyjny', 'Akcje w commicie'], ['merge', 'Co się stało'], ['time-travel-vacuum', 'Dzień 40'], ['time-travel-vacuum', 'Stare pliki w magazynie'], ['male-pliki-optimize', 'Dane w magazynie'], ['change-data-feed', '_change_type']]) {
      const found = section(sectionId).find(b => b.type === 'table' && b.columns.includes(column));
      if (found?.type !== 'table') throw new Error(`brak tabeli ${column}`);
      expect(found.caption, column).toMatch(/^Ilustracja/);
    }
  });
  it('nie mówi o sobie „lekcja” i nie używa haseł z dymkami, których PDF nie pokaże', () => {
    // Nota o źródłach wymienia sekcje „Lekcja 08” i „Lekcja 10” pliku verified-facts, więc jest poza tym sprawdzeniem.
    expect(JSON.stringify([chapter.lead, chapter.sections, chapter.keyPoints, chapter.glossary, chapter.misconceptions])).not.toMatch(/lekcj|sprawdzałem/i);
    expect(whole).not.toContain('<term');
  });
  it('nie używa strzałek, których nie ma w czcionkach osadzanych w PDF', () => {
    expect(whole).not.toMatch(/[→←↔⇒]/);
  });
  it('błędne przekonania nie powtarzają dosłownie tytułów ramek z treści', () => {
    const titles = chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'callout' ? [b.title] : []));
    for (const m of chapter.misconceptions) for (const title of titles) expect(m.myth.includes(title) || title.includes(m.myth), m.myth).toBe(false);
  });
  // Tego rozdziału nie dotyczy test „treść główna krótsza od lekcji”. Po przebudowie to samodzielny podręcznik
  // od podstaw, bez limitu długości (decyzja Macieja z 2026-11-29), a nie skrót lekcji 08.
});

describe('Knowledge Base: rozdział Apache Spark Fundamentals po przebudowie dydaktycznej', () => {
  const id = 'spark-fundamentals';
  const chapter = chapterById(id)!;
  const section = (sectionId: string) => chapter.sections.find(s => s.id === sectionId)!.blocks;
  const text = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'p' ? [b.html] : b.type === 'list' ? b.items : b.type === 'callout' ? b.html : [])).join(' ');
  const plain = (cell: string) => cell.replace(/<\/?(b|code)>/g, '');
  const tableBy = (sectionId: string, column: string) => {
    const found = section(sectionId).find(b => b.type === 'table' && b.columns.includes(column));
    if (found?.type !== 'table') throw new Error(`brak tabeli z kolumną ${column}`);
    return found;
  };
  const minis = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'tables' ? b.tables : []));
  const code = (sectionId: string, lang: string) => section(sectionId).flatMap(b => (b.type === 'code' && b.lang === lang ? [b.code] : []));
  const figuresOf = <K extends KbFigure['kind']>(sectionId: string, kind: K) =>
    section(sectionId).flatMap(b => (b.type === 'figure' && b.figure.kind === kind ? [b.figure as Extract<KbFigure, { kind: K }>] : []));
  const whole = JSON.stringify(chapter);
  const body = JSON.stringify([chapter.lead, chapter.sections, chapter.keyPoints, chapter.glossary, chapter.misconceptions]);
  const partOf = (sectionId: string) => chapter.sections.findIndex(s => s.id === sectionId) + 1;
  /** Niezależny rachunek na 12 zamówieniach: przychód z opłaconych na dzień, w całości i dla jednego kawałka. */
  const revenue = (rows: office.Order[]) => {
    const out: Record<string, number> = {};
    for (const o of rows) if (o.status === 'paid') out[o.day] = (out[o.day] ?? 0) + o.amount;
    return out;
  };

  it('wskazuje lekcję 00, ma jej tytuł i części w kolejności z example.ts', () => {
    expect(chapter.lessonId).toBe(fundamentals.meta.id);
    expect(chapter.title).toBe(fundamentals.meta.title);
    expect(chapter.sections.map(s => s.id)).toEqual([...office.ORDER]);
    const refs = [...whole.matchAll(/częś(?:ć|ci|ciach) (\d+)(?:(?:–|, | i )(\d+))?/g)].flatMap(m => [m[1], m[2]].filter(Boolean).map(Number));
    expect(refs.length).toBeGreaterThan(15);
    for (const n of refs) expect(n >= 1 && n <= chapter.sections.length, `część ${n}`).toBe(true);
    expect(chapter.lead.join(' ')).toContain(`części ${partOf('silnik-rozproszony')}–${partOf('awarie')}`);
    // Kod DataFrame stoi przed częścią, która używa jego metod collect() i toPandas().
    expect(partOf('dataframe')).toBeLessThan(partOf('pamiec-drivera'));
  });
  it('zbiór kontra pamięć: 32, 320 i 3200 kawałków, a największy zbiór jest ponad 6 razy większy od pamięci', () => {
    const t = tableBy('jedna-maszyna', 'Zbiór');
    expect(t.columns).toEqual(['Zbiór', 'W całości, pamięć 64 GB', 'Kawałki po 128 MB']);
    expect(t.rows.map(r => r[0])).toEqual(['4 GB', '40 GB', '400 GB']);
    expect(t.rows.map(r => Number(r[2]))).toEqual([4, 40, 400].map(gb => (gb * 1024) / 128));
    expect(t.rows.map(r => r[2])).toEqual(['32', '320', '3200']);
    expect(t.rows.map(r => r[1])).toEqual(['mieści się z dużym zapasem', 'mieści się tylko na papierze', 'nie mieści się']);
    expect(400 / 64).toBeGreaterThan(6);
    expect(text('jedna-maszyna')).toContain('ponad 6 razy większy');
    expect(t.caption).toMatch(/^Ilustracja, nie pomiar/);
    // 128 MB to wartość domyślna z dokumentacji, spisana w verified-facts.
    expect(facts).toContain('`spark.sql.files.maxPartitionBytes` domyślnie 134217728 (128 MB)');
  });
  it('12 zamówień: 9 opłaconych, 7 sum częściowych i przychód 220, 180 i 180', () => {
    const tablesOfChunks = minis('jedna-maszyna');
    expect(tablesOfChunks.map(t => t.name)).toEqual(['kawałek A', 'kawałek B', 'kawałek C']);
    expect(tablesOfChunks.map(t => t.rows.length)).toEqual([4, 4, 4]);
    expect(tablesOfChunks.flatMap(t => t.rows.map(r => Number(r[0])))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const all = office.chunks.flatMap(c => c.rows);
    expect(all.filter(o => o.status === 'paid').length).toBe(9);
    const perChunk = office.chunks.map(c => revenue(c.rows));
    expect(perChunk.map(r => Object.keys(r).length)).toEqual([2, 3, 2]);
    expect(perChunk.reduce((n, r) => n + Object.keys(r).length, 0)).toBe(7);
    expect(revenue(all)).toEqual({ '11-01': 220, '11-02': 180, '11-03': 180 });
    const t = tableBy('jedna-maszyna', 'Razem');
    expect(t.rows.map(r => r.map(plain))).toEqual([
      ['11-01', '150', '70', '–', '220'],
      ['11-02', '60', '80', '40', '180'],
      ['11-03', '–', '30', '150', '180']
    ]);
    const prose = text('jedna-maszyna');
    for (const n of ['Z 12 zamówień zostaje 9', 'dwie sumy częściowe (11-01: 150, 11-02: 60), kawałek B trzy, kawałek C dwie', 'Razem 7 sum częściowych', '220 dla 11-01, 180 dla 11-02, 180 dla 11-03']) {
      expect(prose).toContain(n);
    }
    // Ten sam wynik wraca jako tabela zapisana przez kod DataFrame.
    expect(minis('dataframe')[0].rows).toEqual([['11-01', '220'], ['11-02', '180'], ['11-03', '180']]);
  });
  it('analogia biura stoi przed nazwami Sparka i ma komplet pięciu ról', () => {
    expect(tableBy('driver-executory', 'W biurze').rows.map(r => plain(r[1]))).toEqual(['Partycja', 'Task', 'Executor', 'Driver', 'Storage']);
    const intro = text('silnik-rozproszony');
    expect(intro.indexOf('Kierownik sam niczego nie liczy')).toBeLessThan(intro.indexOf('<b>Apache Spark</b>'));
    const order = section('driver-executory').flatMap(b => (b.type === 'h3' ? [b.text] : []));
    expect(order.slice(0, 4)).toEqual(['Teczka, czyli partycja', '„Przelicz tę teczkę”, czyli task', 'Pokój z pracownikami, czyli executor', 'Kierownik, czyli driver']);
    // Biurko to rdzeń: dwa pokoje po dwa biurka dają cztery teczki naraz, tak jak pierwszy wiersz tabeli.
    expect(text('rownoleglosc')).toContain('biurkiem jest <b>rdzeń</b>');
    expect(text('rownoleglosc')).toContain('dwa pokoje po dwa biurka');
    // Kierownik wydaje polecenia, a teczek nie nosi: dane nie płyną przez driver.
    expect(body).not.toMatch(/rozdaje teczki|rozdawał teczki|daje każdemu teczkę/);
    expect(text('driver-executory')).toContain('Teczki nie przechodzą przez biurko kierownika');
    const shuffle = text('etapy-shuffle');
    expect(shuffle.indexOf('przegródki')).toBeLessThan(shuffle.indexOf('<b>shuffle</b>'));
    expect(shuffle).toContain('przegródka to nowa partycja');
    expect(shuffle.indexOf('<b>shuffle</b>')).toBeLessThan(shuffle.indexOf('<b>etap</b>'));
    expect(text('awarie').indexOf('gaśnie światło')).toBeLessThan(text('awarie').indexOf('jest uruchamiany ponownie'));
    expect(shuffle.indexOf('W naszym przykładzie shuffle jest tani')).toBeGreaterThan(-1);
    expect(text('pamiec-drivera').indexOf('Biurko kierownika')).toBeLessThan(text('pamiec-drivera').indexOf('<code>collect()</code>'));
  });
  it('klaster na ilustracji: 2 executory po 2 partycje, a driver dostaje statusy, nie wiersze', () => {
    const [start, end] = figuresOf('driver-executory', 'clusters')[0].panels;
    expect(start.nodes.map(n => n.name)).toEqual(['Driver', 'Executor 1', 'Executor 2']);
    expect(start.nodes[0].note).toContain('4 taski');
    expect(start.shared).toContain('4 partycjach');
    expect(end.nodes[0].note).toBe('dostał statusy tasków, nie wiersze');
    expect(end.shared).toBe('Storage: pliki wyniku');
    expect(office.app.partitions / office.app.executors).toBe(2);
    const walk = section('driver-executory').find(b => b.type === 'list' && b.ordered);
    expect(walk).toMatchObject({ items: { length: 5 } });
    expect(text('driver-executory')).toContain('driver nie dotyka ani jednego wiersza');
  });
  it('równoległość: cztery warianty z tabeli wynikają z liczby partycji i rdzeni', () => {
    const t = tableBy('rownoleglosc', 'Naraz');
    const rows = t.rows.map(r => r.map(Number));
    expect(rows.map(r => [r[0], r[2]])).toEqual([[2, 8], [4, 8], [4, 2], [1, 16]]);
    for (const [executors, slots, tasks, busy, rounds, idle] of rows) {
      expect(slots).toBe(executors * 2);
      expect(busy).toBe(Math.min(tasks, slots));
      expect(rounds).toBe(Math.ceil(tasks / slots));
      expect(idle).toBe(slots - busy);
    }
    expect(rows.map(r => r.slice(3))).toEqual([[4, 2, 0], [8, 1, 0], [2, 1, 6], [2, 8, 0]]);
    const prose = text('rownoleglosc');
    for (const phrase of ['8 tasków i 4 rdzenie, więc naraz liczą się 4', 'Każdy z 8 tasków ma własny rdzeń', '6 rdzeni stoi', 'Jeden executor liczy 16 tasków po 2 naraz, w 8 turach', '4 taski naraz i 28 rdzeni bez pracy', 'każdy executor ma 2 rdzenie']) {
      expect(prose).toContain(phrase);
    }
    // Przykład w większej skali to pierwsze pytanie quizu z lekcji: 8 executorów po 4 rdzenie, 4 partycje.
    expect(fundamentals.quiz[0].q).toContain('8 executorów po 4 rdzenie. DataFrame ma 4 partycje');
    expect(8 * 4 - 4).toBe(28);
    expect(t.caption).toMatch(/^Ilustracja, nie pomiar/);
  });
  it('wyniki z labu mają zakres: 12 tasków i najwyżej 3 naraz oraz 150 rekordów w shuffle\'u', () => {
    const scope = 'Zakres: PySpark 4.0.1 i 4.3.0, ustawienia domyślne, jedna maszyna';
    expect(text('rownoleglosc')).toContain('w lokalnym teście z labu <code>labs/interview_bank/spark_checks.py</code>: 12 partycji przy <code>local[3]</code> dało 12 tasków, z których jednocześnie działały najwyżej 3');
    expect(text('rownoleglosc')).toContain(scope);
    expect(facts).toContain('| 12 partycji na `local[3]` | 12 tasków, jednocześnie najwyżej 3 |');
    expect(text('etapy-shuffle')).toContain('na 100 000 wierszy, 50 kluczach i 3 partycjach wejścia zapisało do shuffle\'u 150 rekordów, czyli 50 kluczy razy 3 partycje');
    expect(text('etapy-shuffle')).toContain(scope);
    expect(facts).toContain('| `groupBy(k).sum` na 100 000 wierszy, 50 kluczy, 3 partycje wejścia | 150 rekordów zapisanych do shuffle\'u (agregacja częściowa) |');
    expect(facts).toContain('| Sort-merge join po `k`, ta sama tabela | 100 000 rekordów zapisanych do shuffle\'u |');
    expect(facts).toContain('| `SELECT … FROM VALUES … WHERE …` + `collect()` | 0 jobów, plan `LocalTableScan` (policzone przez driver) |');
    expect(body).toContain('bez uruchamiania joba');
    expect(body).not.toMatch(/zmierzy/);
  });
  it('shuffle i etapy: 3 taski w etapie 1, 3 w etapie 2 i sumy 150 + 70, 60 + 80 + 40, 30 + 150', () => {
    const [stage1, stage2] = figuresOf('etapy-shuffle', 'lanes')[0].lanes;
    expect(stage1.steps.map(s => s.where)).toEqual(['filtr, potem 2 sumy częściowe', 'filtr, potem 3 sumy częściowe', 'filtr, potem 2 sumy częściowe']);
    expect(stage2.steps.map(s => [s.name, s.where])).toEqual([
      ['11-01', '150 + 70 = 220'],
      ['11-02', '60 + 80 + 40 = 180'],
      ['11-03', '30 + 150 = 180']
    ]);
    expect(tableBy('etapy-shuffle', 'Pojęcie').rows.map(r => plain(r[0]))).toEqual(['Job', 'Etap (stage)', 'Task']);
    expect(text('etapy-shuffle')).toContain('Z 9 opłaconych zamówień robi się 7 sum częściowych');
    expect(text('etapy-shuffle')).toContain('„Jeden task na partycję” obowiązuje <b>w ramach etapu</b>');
  });
  it('poprawki z review PR #38: etap w regule, limit porażek, Spark Connect, opis zamiast danych, ścieżki i kredyty', () => {
    // (1) „Jeden task na partycję” zawsze z etapem, także w podsumowaniu i słowniku.
    expect(chapter.keyPoints.join(' ')).toContain('Task to przeliczenie jednej partycji w ramach etapu');
    expect(chapter.glossary.find(g => g.term === 'Task')!.def).toContain('w ramach jednego etapu');
    expect(text('rownoleglosc')).toContain('nie znaczy, że większy klaster nigdy nie pomoże');
    // (2) Limit porażek opisany jako kolejne porażki tego samego taska, a nie „czwarta porażka kończy job”.
    expect(text('awarie')).toContain('liczbę kolejnych porażek tego samego taska');
    expect(text('awarie')).toContain('To nie jest jedyna ścieżka');
    expect(text('awarie')).toContain('<code>local[K,F]</code>');
    expect(body).not.toMatch(/dopiero po czwartej z rzędu porażce|dopiero czwarta z rzędu porażka/);
    // (3) Pamięć drivera przy collect dotyczy trybu klasycznego. W Spark Connect wynik trafia do klienta.
    expect(text('pamiec-drivera')).toContain('Opis wyżej dotyczy klasycznego trybu');
    expect(text('pamiec-drivera')).toContain('Zebrany wynik zajmuje wtedy pamięć klienta');
    expect(text('spark-pyspark-databricks')).toContain('odczyt ze zdalnego storage nadal idzie siecią');
    // (4) DataFrame to opis, a oba zapisy mają ten sam silnik bez obietnicy identycznego planu.
    expect(text('dataframe')).toContain('nie zawiera zamówień wczytanych do pamięci Twojego programu');
    expect(text('dataframe')).toContain('Nie jest to obietnica identycznego planu');
    expect(text('dataframe')).toContain('Źródłem nie muszą być pliki');
    // (5) Kod nie ma ścieżek s3://, a podwajanie kredytów dotyczy starszej generacji warehouse'ów.
    expect(whole).not.toContain('s3://');
    expect(code('dataframe', 'python')[0]).toContain('spark.read.parquet(orders_path)');
    expect(text('rownoleglosc')).toContain('W generacji 1 każdy kolejny rozmiar to dwa razy więcej kredytów');
  });
  it('wartości domyślne i daty w tekście są w docs/verified-facts.md i stoją w ramkach, nie w głównym toku', () => {
    const deep = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'callout' && b.tone === 'deeper' ? b.html : [])).join(' ');
    const main = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'p' ? [b.html] : b.type === 'list' ? b.items : [])).join(' ');
    expect(deep('awarie')).toContain('<code>spark.task.maxFailures</code>, domyślnie 4');
    expect(facts).toContain('`spark.task.maxFailures` domyślnie 4');
    expect(deep('pamiec-drivera')).toContain('<code>spark.driver.maxResultSize</code>, domyślnie 1 GB');
    expect(facts).toContain('`spark.driver.maxResultSize` domyślnie 1g');
    expect(text('rownoleglosc')).toContain('2–4 partycje na każdy rdzeń');
    expect(facts).toContain('2-4 partitions for each CPU');
    expect(deep('rownoleglosc')).toContain('wartość domyślna ustawienia <code>spark.task.cpus</code>');
    expect(facts).toContain('`spark.task.cpus` domyślnie 1');
    expect(deep('driver-executory')).toContain('domyślnie wyłączona');
    expect(facts).toContain('Dynamiczna alokacja: „disabled by default"');
    expect(deep('etapy-shuffle')).toContain('<code>spark.sql.shuffle.partitions</code>, domyślnie 200');
    for (const year of ['2009', '2010', '2013']) expect(deep('silnik-rozproszony')).toContain(year);
    expect(facts).toContain('Spark zaczął się w 2009 w UC Berkeley AMPLab, otwarty na początku 2010, w Apache Software Foundation od 2013');
    expect(chapter.lead.join(' ')).toContain('Apache Spark 4.3.0');
    // Nazwy ustawień Sparka nie pojawiają się w głównym toku żadnej części.
    for (const s of chapter.sections) expect(main(s.id), s.id).not.toMatch(/spark\.[a-z]+\.[a-zA-Z.]+/);
  });
  it('wynik: tylko droga przez collect() obciąża driver, a trzy sposoby na wynik są w kodzie', () => {
    const lanes = figuresOf('pamiec-drivera', 'lanes')[0].lanes;
    expect(lanes.map(l => l.steps.some(s => s.hot))).toEqual([false, true]);
    expect(lanes[1].steps.filter(s => s.hot).map(s => s.where)).toEqual(['z executorów do drivera', 'driver, jeden proces']);
    for (const lane of lanes) expect(lane.steps.length).toBe(3);
    const snippet = code('pamiec-drivera', 'python')[0];
    for (const call of ['daily.write.parquet(daily_path)', 'orders.show(5)', 'daily.collect()']) expect(snippet).toContain(call);
  });
  it('kod PySpark ma cztery instrukcje, a SQL ich odpowiedniki', () => {
    const py = code('dataframe', 'python')[0];
    for (const piece of ['spark.read.parquet(orders_path)', 'orders.status == "paid"', 'paid.groupBy("day").sum("amount")', 'daily.write.parquet(daily_path)']) expect(py).toContain(piece);
    const q = code('dataframe', 'sql')[0];
    for (const piece of ['CREATE TABLE daily_revenue AS', 'SELECT day, SUM(amount)', 'FROM orders', "WHERE status = 'paid'", 'GROUP BY day']) expect(q).toContain(piece);
    const walk = section('dataframe').find(b => b.type === 'list' && b.ordered);
    expect(walk).toMatchObject({ items: { length: 4 } });
    // Skrypt z pierwszej części liczy to samo w pandas.
    expect(code('jedna-maszyna', 'python')[0]).toContain('paid.groupby("day").amount.sum()');
  });
  it('trzy warstwy: dwie górne są wspólne, dolna to miejsce uruchomienia', () => {
    const stacks = figuresOf('spark-pyspark-databricks', 'stacks')[0];
    expect(stacks.columns.map(c => c.label)).toEqual(['Laptop', 'Własny klaster', 'Databricks']);
    for (const column of stacks.columns) expect(column.layers.slice(0, 2).map(l => l.text)).toEqual(['PySpark', 'Apache Spark']);
    expect(new Set(stacks.columns.map(c => c.layers[2].text)).size).toBe(3);
  });
  it('wybór narzędzia: trzy sytuacje i punkty wyjścia pandas, hurtownia, Spark', () => {
    const blocks = section('wybor-narzedzia');
    const picks = blocks.flatMap(b => (b.type === 'p' ? [b.html.match(/^<b>Punkt wyjścia: ([^.]+)\.<\/b>/)?.[1]] : [])).filter(Boolean);
    expect(picks).toEqual(['pandas', 'hurtownia', 'Spark']);
    expect(picks).toEqual(fundamentals.choose.cases.map(c => fundamentals.choose.options[c.correct].toLowerCase().replace('spark', 'Spark')));
    expect(blocks.filter(b => b.type === 'p' && b.html.startsWith('<b>Zastrzeżenie.</b>')).length).toBe(3);
  });
  it('każdy most do Snowflake, pandas, dbt albo SQL mówi, gdzie analogia się kończy', () => {
    const bridges = chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'callout' && b.tone === 'known' ? [b] : []));
    expect(bridges.length).toBeGreaterThanOrEqual(9);
    for (const bridge of bridges) {
      expect(bridge.html.length, bridge.title).toBeGreaterThanOrEqual(2);
      expect(bridge.html.slice(1).join(' '), bridge.html[0].slice(0, 50)).toMatch(/Analogia kończy się/);
    }
  });
  it('ma ilustrację albo tabelę w każdej części', () => {
    for (const s of chapter.sections) expect(s.blocks.some(b => b.type === 'figure' || b.type === 'table' || b.type === 'tables'), s.id).toBe(true);
  });
  it('nie mówi o sobie „lekcja” i nie używa haseł z dymkami, których PDF nie pokaże', () => {
    // Nota o źródłach wymienia sekcje „Lekcja 00”, „Lekcja 02” i „Lekcja 03” pliku verified-facts, więc jest poza tym sprawdzeniem.
    expect(body).not.toMatch(/lekcj/i);
    expect(whole).not.toContain('<term');
  });
  it('nie używa strzałek, których nie ma w czcionkach osadzanych w PDF', () => {
    expect(whole).not.toMatch(/[→←↔⇒]/);
  });
  it('błędne przekonania nie powtarzają dosłownie tytułów ramek z treści', () => {
    const titles = chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'callout' ? [b.title] : []));
    for (const m of chapter.misconceptions) for (const title of titles) expect(m.myth.includes(title) || title.includes(m.myth), m.myth).toBe(false);
  });
  // Tego rozdziału nie dotyczy test „treść główna krótsza od lekcji”. Po przebudowie to samodzielny podręcznik
  // od podstaw, bez limitu długości (decyzja Macieja z 2026-11-29), a nie skrót lekcji 00.
});

describe('Knowledge Base: rozdział Transformations, Actions & Lazy Evaluation po przebudowie dydaktycznej', () => {
  const id = 'spark-lazy-evaluation';
  const chapter = chapterById(id)!;
  const section = (sectionId: string) => chapter.sections.find(s => s.id === sectionId)!.blocks;
  const text = (sectionId: string) => section(sectionId).flatMap(b => (b.type === 'p' ? [b.html] : b.type === 'list' ? b.items : b.type === 'callout' ? b.html : [])).join(' ');
  const plain = (cell: string) => cell.replace(/<\/?(b|code)>/g, '');
  const tableBy = (sectionId: string, column: string) => {
    const found = section(sectionId).find(b => b.type === 'table' && b.columns.includes(column));
    if (found?.type !== 'table') throw new Error(`brak tabeli z kolumną ${column}`);
    return found;
  };
  const code = (sectionId: string, lang: string) => section(sectionId).flatMap(b => (b.type === 'code' && b.lang === lang ? [b.code] : []));
  const figureOf = <K extends KbFigure['kind']>(sectionId: string, kind: K) => {
    const found = section(sectionId).flatMap(b => (b.type === 'figure' ? [b.figure] : [])).find(f => f.kind === kind);
    if (!found) throw new Error(`brak ilustracji ${kind} w części ${sectionId}`);
    return found as Extract<KbFigure, { kind: K }>;
  };
  const squash = (s: string) => s.replace(/\s+/g, '');
  const printed = (output: string) => output.replace(/<[^>]+>/g, '');
  const [timing, planExperiment, recount, errors, jobs] = lazy.experiments;
  const ENV = 'PySpark 4.0.1 i 4.3.0, <code>local[3]</code>, ustawienia domyślne';
  const whole = JSON.stringify(chapter);
  const partOf = (sectionId: string) => chapter.sections.findIndex(s => s.id === sectionId) + 1;

  it('kolejność części jest taka jak w example.ts, a odsyłacze „część N” wskazują istniejące części', () => {
    expect(chapter.sections.map(s => s.id)).toEqual([...lazyKb.ORDER]);
    const refs = [...whole.matchAll(/częś(?:ć|ci|ciach) (\d+)(?:(?:–|, | i )(\d+))?/g)].flatMap(m => [m[1], m[2]].filter(Boolean).map(Number));
    expect(refs.length).toBeGreaterThan(10);
    for (const n of refs) expect(n >= 1 && n <= chapter.sections.length, `część ${n}`).toBe(true);
    // Wstęp obiecuje trzy bloki: dlaczego Spark czeka, co zyskuje i czym się za to płaci.
    const lead = chapter.lead.join(' ');
    for (const range of [['linijka-po-linijce', 'przed-akcja'], ['plan-po-optymalizacji', 'predicate-pushdown'], ['druga-akcja', 'w-praktyce']]) {
      expect(lead).toContain(`części ${partOf(range[0])}–${partOf(range[1])}`);
    }
    // Tabele z ostatniej części odsyłają do części, które naprawdę opisują dany mechanizm.
    expect(tableBy('w-praktyce', 'Nawyk').rows.map(r => r[2])).toEqual(['3', '4', '5', '6, 7', '7', '8', '9']);
    expect(tableBy('w-praktyce', 'Gdzie analogia się kończy').rows.map(r => r[3])).toEqual(['1, 2', '2', '2, 6', '4', '5', '7', '8', '9']);
  });
  it('tabela subs to dziewięć wierszy z labu, a wynik zapytania wynika z tych wierszy', () => {
    // Każdy wiersz przykładu jest w kodzie labu, więc liczby z lokalnych testów opisują tę samą tabelę.
    for (const r of lazyKb.subs) expect(lazyLabSource, String(r.id)).toContain(`(${r.id}, "${r.publisher}", "${r.status}", ${r.price})`);
    expect(lazyKb.subs.length).toBe(9);
    const mini = tableBy('linijka-po-linijce', 'subscription_id');
    expect(mini.columns).toEqual(['subscription_id', 'publisher_id', 'status', 'price']);
    expect(mini.rows).toEqual(lazyKb.subs.map(r => [String(r.id), r.publisher, r.status, r.price.toFixed(2)]));
    // Wynik policzony tutaj niezależnie: aktywne subskrypcje pogrupowane po wydawcy.
    const active = lazyKb.subs.filter(r => r.status === 'active');
    const expected = ['A', 'B', 'C'].map(pub => {
      const rows = active.filter(r => r.publisher === pub);
      return [pub, String(rows.length), rows.reduce((n, r) => n + r.price, 0).toFixed(2)];
    });
    expect(expected).toEqual([['A', '2', '14.98'], ['B', '2', '14.98'], ['C', '2', '14.98']]);
    const result = tableBy('linijka-po-linijce', 'mrr');
    expect(result.rows).toEqual(expected);
    expect(result.caption).toContain('6 subskrypcji jest aktywnych');
    expect(text('transformacje-akcje')).toContain('nie trzyma 6 aktywnych subskrypcji');
    // Wydruk show() ma te same trzy wiersze. Kolejność bez orderBy nie jest gwarantowana i tekst to mówi.
    const shown = code('transformacje-akcje', 'plan')[0];
    for (const [pub, n, mrr] of expected) expect(shown).toContain(`|           ${pub}|   ${n}|${mrr}|`);
    expect(text('transformacje-akcje')).toContain('Bez <code>orderBy</code> Spark nie obiecuje żadnej kolejności wierszy');
    expect(facts).toContain('`show()` wypisało trzy wiersze: B, C i A, każdy z 2 subskrypcjami i sumą 14.98');
    // Zapytanie SQL i kod PySpark liczą to samo: filtr po statusie, grupowanie po wydawcy, liczba i suma.
    expect(code('linijka-po-linijce', 'sql')[0]).toContain(`WHERE status = 'active'`);
    expect(squash(code('linijka-po-linijce', 'python')[0])).toContain('count("*").alias("subs"),sum("price").alias("mrr")');
  });
  it('duża tabela: 80 kolumn, z których potrzebne są 3, a nazwy pojęć padają dopiero po intuicji', () => {
    const prose = text('linijka-po-linijce');
    for (const phrase of ['2 mld wierszy i 80 kolumn', 'choć 77 z nich nikt nie użyje', '3 kolumn z 80', 'pozostałych 77']) expect(prose).toContain(phrase);
    expect([lazyKb.big.columns, lazyKb.big.needed, lazyKb.big.columns - lazyKb.big.needed]).toEqual([80, 3, 77]);
    const [eager, lazily] = figureOf('linijka-po-linijce', 'lanes').lanes;
    expect(eager.steps.map(s => s.hot)).toEqual([true, true, false]);
    expect(lazily.steps.some(s => s.hot)).toBe(false);
    expect(lazily.steps[2].where).toBe('3 kolumny z 80');
    // Część 1 pokazuje problem i intuicję. Nazwy (transformacja, akcja, lazy evaluation) są dopiero w części 2.
    expect(prose.indexOf('pandas odpowiedź jest oczywista')).toBeLessThan(prose.indexOf('kup mleko'));
    expect(prose.indexOf('kup mleko')).toBeLessThan(prose.indexOf('Spark wybiera kartkę'));
    expect(JSON.stringify(section('linijka-po-linijce'))).not.toMatch(/transformacj|lazy evaluation|<b>akcj/i);
    const names = text('transformacje-akcje');
    for (const term of ['<b>transformacja</b>', '<b>akcja</b>', '<b>lazy evaluation</b>']) expect(names).toContain(term);
  });
  it('transformacje i akcje: każda operacja z zadania w Academy stoi w tabeli po właściwej stronie, a cache po żadnej', () => {
    const rows = tableBy('transformacje-akcje', 'Rodzaj').rows;
    expect(rows.map(r => plain(r[1]))).toEqual(['transformacje', 'akcje', 'akcje']);
    const named = (action: number) => lazy.tasks.pickActions.filter(([name, isAction]) => isAction === action && name !== 'cache').map(([name]) => name);
    expect(named(0)).toEqual(['filter', 'withColumn', 'groupBy', 'orderBy', 'join']);
    expect(named(1)).toEqual(['show', 'collect', 'write.saveAsTable', 'count', 'toPandas', 'take']);
    for (const name of named(0)) expect(rows[0][0], name).toContain(`<code>${name}</code>`);
    for (const name of named(1)) expect(rows[1][0] + rows[2][0], name).toContain(`<code>${name}</code>`);
    for (const name of named(1)) expect(rows[0][0], name).not.toContain(`<code>${name}</code>`);
    expect(JSON.stringify(rows)).not.toContain('cache');
    expect(lazy.tasks.pickActions.find(([name]) => name === 'cache')![1]).toBe(0);
    expect(text('transformacje-akcje')).toContain('<code>cache()</code> nie jest akcją');
    const click = lazy.tasks.clickLine;
    expect(click.correct).toBe(click.lines.length - 1);
    expect(click.lines[click.correct]).toContain('.show()');
    expect(code('transformacje-akcje', 'python')[0]).toBe('per_pub.cache()\nper_pub.show()');
    // Czasy z wydruku labu: przecinek dziesiętny w tekście, kropka w wydruku.
    expect(timing.output).toContain('definicja: 0.24 s   show(): 1.32 s');
    expect(text('transformacje-akcje')).toContain('trwało 0,24 s, a jedno <code>show()</code> 1,32 s. Czasy zależą od maszyny');
    // spark.sql: zapytania są leniwe, polecenia wykonują się od razu. Fakt z dokumentacji, spisany w verified-facts.
    expect(text('transformacje-akcje')).toContain('według dokumentacji Apache Spark wykonują się od razu');
    expect(facts).toContain('„SQL commands: spark.sql("insert …"), spark.sql("create …"), etc" mają „Eager execution"');
    expect(facts).toContain('„If values is not provided, Spark will eagerly compute the distinct values in pivot_col');
  });
  it('joby przy definicji: siedem wierszy tabeli zgadza się z wynikami labów', () => {
    const t = tableBy('przed-akcja', 'Joby już przy definicji');
    expect(t.rows.map(r => [plain(r[0]), r[1]])).toEqual([
      ['read.parquet(ścieżka)', '1'],
      ['read.schema(...).parquet(ścieżka)', '0'],
      ['spark.table(...) i filter', '0'],
      ['read.csv z nagłówkiem', '1'],
      ['read.csv z nagłówkiem i inferSchema', '2'],
      ['groupBy(...).pivot("status")', '4'],
      ['groupBy(...).pivot("status", [wartości])', '0']
    ]);
    for (const row of [
      '| `spark.read.parquet(ścieżka)` uruchamia job | 1 job (schemat z metadanych pliku, wiersze nieczytane) |',
      '| `read.schema(...).parquet(ścieżka)` | 0 jobów |',
      '| `spark.table(...)` + filter (schemat z katalogu) | 0 jobów |',
      '| `read.csv` z `header` / z `header` i `inferSchema` | 1 job / 2 joby |',
      '| `groupBy.pivot("status")` bez listy wartości | 4 joby już przy definicji |',
      '| `groupBy.pivot("status", [wartości])` | 0 jobów przy definicji |'
    ]) expect(facts).toContain(row);
    const prose = text('przed-akcja');
    expect(prose).toContain(`W lokalnym teście (${ENV})`);
    expect(timing.output).toContain('read.parquet uruchomił jobów: 1');
    // Najpierw sytuacja (literówka, którą chcesz zobaczyć od razu), potem nazwa „schemat”, potem liczenie jobów.
    expect(prose.indexOf('Kiedy chcesz się o tym dowiedzieć')).toBeLessThan(prose.indexOf('<b>schematu</b>'));
    expect(prose.indexOf('<b>schematu</b>')).toBeLessThan(prose.indexOf('<b>job</b>'));
    expect(prose).toContain('Zdanie „przed akcją Spark niczego nie czyta” jest więc za mocne');
  });
  it('plany to wydruki explain() z Academy, a ReadSchema ma 0, 1 i 3 kolumny', () => {
    const [logical, scan] = planExperiment.explainers!;
    expect(code('plan-po-optymalizacji', 'plan')).toEqual([logical.lines.map(l => l.code).join('\n'), scan.lines.map(l => l.code).join('\n')]);
    expect(logical.order).toBe('bottom-up');
    expect(scan.order).toBe('top-down');
    expect(text('plan-po-optymalizacji')).toMatch(/Czytaj go od dołu.*Te trzy linie czytaj od góry/);
    // Kolejność objaśnień idzie od źródła do wyniku, czyli od ostatniej linii planu do pierwszej.
    const fromSource = [...logical.lines].reverse().map(l => l.code.match(/[A-Z]\w+/)![0]);
    const explained = section('plan-po-optymalizacji').flatMap(b => (b.type === 'list' ? [b.items.map(i => i.match(/^<b>(\w+)<\/b>/)?.[1])] : []));
    expect(explained[0]).toEqual(fromSource);
    expect(explained[1]).toEqual(scan.lines.map(l => l.code.match(/[A-Z]\w+/)![0]));
    // Zestawienie „kod kontra plan” ma te same cztery węzły, a dwa z nich mają coś dopisanego przez optymalizator.
    const versus = tableBy('plan-po-optymalizacji', 'Co jest w planie po optymalizacji').rows;
    expect(versus.map(r => r[1].match(/^<b>(\w+)<\/b>/)![1])).toEqual(fromSource);
    expect(versus.filter(r => r[1].includes('dopisany')).map(r => r[1].match(/^<b>(\w+)<\/b>/)![1])).toEqual(['Filter', 'Project']);
    expect(logical.lines.find(l => l.code.includes('Filter'))!.code).toContain('isnotnull(status');
    const t = tableBy('plan-po-optymalizacji', 'Kolumny w ReadSchema');
    expect(t.rows.map(r => Number(r[1].split(':')[0]))).toEqual(lazy.tasks.columns.map(c => c[1]));
    expect(lazy.tasks.columns.map(c => c[1])).toEqual([0, 1, 3]);
    expect(scan.lines.find(l => l.code.startsWith('ReadSchema'))!.code.split(',').length).toBe(3);
    expect(planExperiment.choices[planExperiment.correct]).toBe('3');
    expect(facts).toContain('`ReadSchema` 3 z 4 kolumn');
    expect(facts).toContain('| `count()` na surowym pliku: `ReadSchema` | puste (`struct<>`) |');
    expect(facts).toContain('| filter + `count()`: `ReadSchema` | tylko `status` |');
  });
  it('column pruning na ilustracji: zapis wierszowy czyta 20 wartości, żeby użyć 15, a kolumnowy czyta 15', () => {
    const f = figureOf('plan-po-optymalizacji', 'cells');
    expect(f.columns).toEqual(['subscription_id', 'publisher_id', 'status', 'price']);
    expect(f.rows).toEqual(lazyKb.subs.slice(0, 5).map(r => [String(r.id), r.publisher, r.status, r.price.toFixed(2)]));
    // Potrzebne są dokładnie te kolumny, które wymienia ReadSchema w wydruku planu.
    const scanLine = planExperiment.explainers![1].lines.find(l => l.code.startsWith('ReadSchema'))!.code;
    expect(f.need.map(i => f.columns[i])).toEqual([...scanLine.matchAll(/(\w+):/g)].map(m => m[1]).filter(n => n !== 'ReadSchema'));
    expect(cellCounts(f.rows.length, f.columns.length, f.need, 'row')).toEqual({ read: 20, needed: 15, total: 20 });
    expect(cellCounts(f.rows.length, f.columns.length, f.need, 'column')).toEqual({ read: 15, needed: 15, total: 20 });
    expect(f.panels.map(x => x.layout)).toEqual(['row', 'column']);
    // Nazwa „column pruning” pada dopiero po zestawieniu kodu z planem.
    const prose = text('plan-po-optymalizacji');
    expect(prose.indexOf('skreśla to, co niepotrzebne')).toBeLessThan(prose.indexOf('<b>column pruning</b>'));
  });
  it('row groups: 2 z 4 grup do rozważenia w danych ułożonych, 4 z 4 w rozsianych, dla każdego progu', () => {
    const f = figureOf('predicate-pushdown', 'stacks');
    const groups = [lazyKb.rowGroups.sorted, lazyKb.rowGroups.scattered];
    // Wartości ilustracji są te same co w Academy, żeby oba materiały pokazywały ten sam przykład.
    expect(groups).toEqual([lazy.pushdown.sorted, lazy.pushdown.scattered]);
    expect(lazyKb.rowGroups.threshold).toBe(lazy.pushdown.defaultFilter);
    // Każda grupa ma na ilustracji swój zakres i decyzję wynikającą z reguły „max > próg”.
    expect(f.columns.map(c => c.layers.map(l => l.text))).toEqual(groups.map(gs => gs.map(g => `${g.min}–${g.max}: ${g.max > 1000 ? 'do rozważenia' : 'pominięta'}`)));
    expect(f.columns.map(c => c.label)).toEqual(['Dane ułożone po amount: do rozważenia 2 z 4', 'Wartości rozsiane po pliku: do rozważenia 4 z 4']);
    expect(f.columns.map(c => c.layers.filter(l => l.text.endsWith('do rozważenia')).length)).toEqual([2, 4]);
    const limits = [lazyKb.rowGroups.otherThresholds.low, lazyKb.rowGroups.threshold, lazyKb.rowGroups.otherThresholds.high];
    expect(limits).toEqual(lazy.pushdown.filters);
    expect(limits.map(limit => lazyKb.rowGroups.sorted.filter(g => g.max > limit).length)).toEqual([4, 2, 1]);
    expect(limits.map(limit => lazyKb.keptGroups(lazyKb.rowGroups.scattered, limit))).toEqual([4, 4, 4]);
    const prose = text('predicate-pushdown');
    for (const phrase of ['te z maksimum 400 i 850', 'Przy progu 2000 do rozważenia zostałaby 1 grupa, a przy progu 300 wszystkie 4', 'nie ma czego pominąć: każda grupa może zawierać pasujący wiersz', 'Pudła z napisem „10–400” nie musisz otwierać']) {
      expect(prose).toContain(phrase);
    }
    // Archiwum z pudłami i znany pruning stoją przed nazwami row groups i predicate pushdown.
    expect(prose.indexOf('archiwum')).toBeLessThan(prose.indexOf('<b>row groups</b>'));
    expect(prose.indexOf('<b>row groups</b>')).toBeLessThan(prose.indexOf('<b>predicate pushdown</b>'));
  });
  it('pushdown na prawdziwym pliku: 46 138 wierszy tylko dla danych posortowanych z włączonym pushdownem', () => {
    const t = tableBy('predicate-pushdown', 'Wiersze oddane przez skan');
    expect(t.rows.map(r => [plain(r[0]), r[1], r[2]])).toEqual([
      ['posortowane po amount', 'włączony', '46 138'],
      ['posortowane po amount', 'wyłączony', '400 000'],
      ['nieposortowane', 'włączony', '400 000'],
      ['nieposortowane', 'wyłączony', '400 000']
    ]);
    for (const row of [
      '| posortowane po `amount` | true | 46 138 (dokładnie 4 grupy z 31, których max > 4500) | `[IsNotNull(amount), GreaterThan(amount,4500)]` |',
      '| posortowane po `amount` | false | 400 000 | takie samo |',
      '| nieposortowane (każda grupa 0..4999) | true | 400 000 | takie samo |',
      '| nieposortowane | false | 400 000 | takie samo |',
      '400 000 wierszy, filtr `amount > 4500`, wynik 39 920 wierszy, plik z 31 row groups'
    ]) expect(facts).toContain(row);
    const prose = text('predicate-pushdown');
    for (const phrase of ['400 000 wierszy w 31 row groups', 'spełnia 39 920 wierszy', `W lokalnym teście (${ENV})`, '4 grupy z 31, których maksimum przekracza 4500', '<code>[IsNotNull(amount), GreaterThan(amount,4500)]</code>']) expect(prose).toContain(phrase);
  });
  it('druga akcja: kod i wydruk są z Academy, licznik pokazuje 9, 18 i 27, a wyjątek to powtórzone collect()', () => {
    expect(code('druga-akcja', 'python').map(squash)).toEqual([squash(lazy.tasks.predict.code.replace(/#.*$/m, ''))]);
    expect(lazy.tasks.predict.options[lazy.tasks.predict.correct]).toBe('27');
    expect(code('druga-akcja', 'plan')).toEqual([printed(recount.output!)]);
    expect(printed(recount.output!)).toContain('bez cache:  po show() 9, po count() 18');
    expect(printed(recount.output!)).toContain('collect() dwa razy na tym samym DataFrame: 9, potem 9');
    const prose = text('druga-akcja');
    for (const phrase of [`W lokalnym teście (${ENV}, bez cache) licznik pokazał kolejno 9, 18 i 27`, '9 subskrypcji, zapisane w jednej <b>partycji</b>', 'jeden etap wykonany i jeden pominięty', '„may be recomputed”', 'może policzyć część albo całość planu od nowa']) {
      expect(prose).toContain(phrase);
    }
    expect(figureOf('druga-akcja', 'lanes').lanes[0].steps.map(s => s.where)).toEqual(['plan od źródła, licznik 9', 'plan od źródła, licznik 18', 'plan od źródła, licznik 27']);
    expect(lazyKb.lab.recount).toEqual([9, 18, 27]);
    // Przepis i kuchnia stoją przed eksperymentem z UDF, a wąski wyjątek jest w ramce, nie w głównym toku.
    expect(prose.indexOf('kuchnia gotuje drugi raz')).toBeLessThan(prose.indexOf('<b>UDF</b>'));
    const exception = section('druga-akcja').find(b => b.type === 'callout' && b.title.includes('ponowne użycie wyników'));
    expect(exception?.type === 'callout' && exception.tone).toBe('deeper');
    for (const row of [
      '| Wiersze przerobione przez filter: show, count, show bez cache | 9, 18, 27 |',
      '| Druga akcja, plan z shuffle\'em: collect + collect na tym samym DataFrame | 9, 9. W Spark UI: 1 stage wykonany, 1 pominięty (skipped). Tak samo z AQE i bez |',
      '| show + show, count + count, show + count, collect na DataFrame pochodnym | 9, 18 (liczone od nowa). Tak samo z AQE i bez |',
      '| collect + collect, plan bez shuffle\'u | 9, 18 |',
      'UDF: wywołania mogą zostać wyeliminowane albo powtórzone przez optymalizator'
    ]) expect(facts).toContain(row);
  });
  it('cache: 0 po samym cache(), potem 9, 9, 9, a take(1) zapamiętuje 1 partycję z 3', () => {
    expect(printed(recount.output!)).toContain('z cache():  po cache() 0, po show() 9, po count() 9, po drugim show() 9');
    const prose = text('cache');
    for (const phrase of ['po samym <code>cache()</code> było 0, a po kolejnych trzech akcjach 9, 9 i 9', 'zapamiętał 1 partycję z 3 (licznik 3)', '(licznik 9, 3 z 3)', '<code>MEMORY_AND_DISK_DESER</code>', 'znów urósł o 9', `lokalnego testu <code>lazy_conditions_lab.py</code> (${ENV})`]) expect(prose).toContain(phrase);
    expect(tableBy('cache', 'Licznik z cache()').rows.map(r => [plain(r[0]), r[1], r[2]])).toEqual([['1. show()', '9', '9'], ['2. count()', '18', '9'], ['3. show()', '27', '9']]);
    const fill = figureOf('cache', 'stacks');
    expect(fill.columns.map(c => c.label)).toEqual(['Po cache(): licznik 0', 'Po take(1): licznik 3', 'Po count(): licznik 9']);
    expect(fill.columns.map(c => c.layers.filter(l => l.text === 'w cache').length)).toEqual([0, 1, 3]);
    for (const column of fill.columns) expect(column.layers.length).toBe(3);
    // Lodówka stoi przed listą czterech własności, a nazwa poziomu przechowywania dopiero w ramce.
    expect(prose.indexOf('do lodówki')).toBeLessThan(prose.indexOf('Cztery własności'));
    expect(section('cache').filter(b => b.type === 'p').map(b => (b.type === 'p' ? b.html : '')).join(' ')).not.toContain('MEMORY_AND_DISK_DESER');
    expect(lazy.tasks.predict.cacheOptions[lazy.tasks.predict.cacheCorrect]).toBe('9');
    for (const row of [
      '| To samo z `cache()` | 0 po samym cache, potem 9, 9, 9 |',
      '| `cache()` na 3 partycjach, potem `take(1)` | licznik 3, w cache 1 z 3 partycji |',
      '| potem `count()` | licznik 9, w cache 3 z 3 partycji. Drugi `count()`: licznik bez zmian |',
      '| Poziom przechowywania po `df.cache()` | `MEMORY_AND_DISK_DESER` |',
      '| DataFrame pochodny (filter + count) na zcache\'owanym | licznik bez zmian (czyta z cache) |',
      '| Identyczny plan zbudowany od zera w innej zmiennej | też trafia w cache (`InMemoryTableScan` w planie) |',
      '| `unpersist()`, potem `count()` | licznik rośnie o 9 (liczone od nowa) |',
      'Stare partycje są usuwane z cache w trybie LRU'
    ]) expect(facts).toContain(row);
  });
  it('błędy: wydruk jest z Academy, kod ma te same trzy wiersze i ten sam rzut, a warunki mają pokrycie w labie', () => {
    expect(code('bledy', 'plan')).toEqual([printed(errors.output!)]);
    const snippet = squash(code('bledy', 'python')[0]);
    const source = squash(lazy.tasks.findCause.lines.join('\n'));
    for (const fragment of ['("1","10"),("2","abc"),("3","30")', '"idstring,amount_strstring"', 'col("amount_str").cast("int")', 'big=typed.filter(col("amount")>5)', 'print("zdefiniowane")', 'big.show()']) {
      expect(snippet, fragment).toContain(fragment);
      expect(source, fragment).toContain(fragment);
    }
    expect(lazy.tasks.findCause.lines[lazy.tasks.findCause.correct]).toContain('.cast("int")');
    expect(errors.choices[errors.correct]).toBe('Dopiero w show()');
    // Trzy akcje na DataFrame z wadliwym rzutem: błąd tylko tam, gdzie akcja potrzebuje kolumny amount.
    expect(tableBy('bledy', 'Wynik').rows.map(r => [plain(r[0]), r[1], plain(r[2])])).toEqual([
      ['big.show()', 'tak, przez filtr', 'błąd CAST_INVALID_INPUT'],
      ['typed.select("id").collect()', 'nie', 'bez błędu'],
      ['typed.count()', 'nie', 'bez błędu']
    ]);
    for (const row of [
      '| Literówka w nazwie kolumny | `AnalysisException` od razu, przy definicji |',
      '| `cast("int")` na wartości `"abc"` | brak błędu przy definicji, `CAST_INVALID_INPUT` przy akcji |',
      '| Zły rzut, akcja nie używa kolumny (`select("id").collect()`, `count()`) | brak błędu |',
      '| Zły rzut przy `spark.sql.ansi.enabled=false` (DataFrame zbudowany po zmianie ustawienia) | brak błędu, wartość `NULL` |',
      '| `try_cast` zamiast `cast`, ANSI włączone | brak błędu, wartość `NULL` |',
      'Spark Connect odkłada analizę i rozwiązywanie nazw do wykonania (albo do odczytu schematu)',
      'Tylko API Spark Connect',
      '„By default, spark.sql.ansi.enabled is true'
    ]) expect(facts).toContain(row);
    expect(text('bledy')).toContain('Tego wariantu lab nie uruchamia');
    // Spark Connect jest w ramce ostrzegawczej w głównym toku, bo dotyczy serverless w Databricks.
    const connect = section('bledy').find(b => b.type === 'callout' && b.html.join(' ').includes('Spark Connect'));
    expect(connect?.type === 'callout' && connect.tone).toBe('warn');
  });
  it('joby: wydruk jest z Academy, a 1, 5, 21 i 200 partycji daje 1, 2, 3 i 5 jobów', () => {
    expect(code('joby', 'plan')).toEqual([printed(jobs.output!)]);
    expect(printed(jobs.output!)).toContain('AQE=true   show(): 2   count(): 3   collect(): 2');
    expect(printed(jobs.output!)).toContain('AQE=false  show(): 5   count(): 1   collect(): 1');
    const t = tableBy('joby', 'Joby w show() bez AQE');
    expect(t.rows).toEqual([['1', '1'], ['5', '2'], ['21', '3'], ['200', '5']]);
    expect(facts).toContain('| `show()` bez AQE przy 1 / 5 / 21 / 200 partycjach po shuffle\'u | 1 / 2 / 3 / 5 jobów (`spark.sql.limit.scaleUpFactor` = 4) |');
    // Porcje 1, 4, 16, 64 i reszta: tyle prób przewiduje wyjaśnienie dla każdej liczby partycji z tabeli.
    const tries = (partitions: number) => {
      let [done, step, n] = [0, 1, 0];
      while (done < partitions) {
        done += step;
        step *= 4;
        n++;
      }
      return n;
    };
    expect(t.rows.map(r => tries(Number(r[0])))).toEqual(t.rows.map(r => Number(r[1])));
    expect(t.rows.map(r => lazyKb.showTries(Number(r[0])))).toEqual(t.rows.map(r => Number(r[1])));
    const prose = text('joby');
    for (const phrase of [`W lokalnym teście (${ENV})`, '1, 4, 16, 64 i resztę', 'wniosek z eksperymentu', 'od wersji 3.2.0', 'Zdanie „jedna akcja to jeden job” jest więc za proste']) expect(prose).toContain(phrase);
    expect(facts).toContain('AQE domyślnie włączone od Apache Spark 3.2.0');
    expect(chapter.keyPoints.join(' ')).toContain('dało 2 joby z AQE i 5 bez');
  });
  it('wyniki labów są podpisane jako lokalne testy, a rozdział nie mówi „zmierzyłem”', () => {
    for (const sectionId of ['transformacje-akcje', 'przed-akcja', 'predicate-pushdown', 'druga-akcja', 'cache', 'joby']) expect(text(sectionId), sectionId).toMatch(/lokaln(ym|ego) te[sś]/);
    expect(chapter.lead.join(' ')).toMatch(/PySpark 4\.0\.1 i 4\.3\.0, klasyczny PySpark w trybie <code>local\[3\]<\/code>.*nie gwarancje Sparka/);
    expect(whole).not.toMatch(/zmierzy/i);
    // Uruchomienie kontrolne labów z dnia przebudowy jest odnotowane w verified-facts.
    expect(facts).toContain('Uruchomienie kontrolne 2026-11-29');
  });
  it('każdy most do Snowflake, dbt albo pandas mówi, gdzie analogia się kończy', () => {
    const bridges = chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'callout' && b.tone === 'known' ? [b] : []));
    expect(bridges.length).toBe(chapter.sections.length);
    for (const bridge of bridges) {
      expect(bridge.html.length, bridge.title).toBeGreaterThanOrEqual(2);
      expect(bridge.html.slice(1).join(' '), bridge.html[0].slice(0, 50)).toMatch(/analogi/i);
    }
    // Każda część ma co najmniej jeden taki most.
    for (const s of chapter.sections) expect(s.blocks.some(b => b.type === 'callout' && b.tone === 'known'), s.id).toBe(true);
    const cheat = tableBy('w-praktyce', 'Gdzie analogia się kończy').rows;
    expect(cheat.map(r => plain(r[0]))).toEqual([
      'DataFrame w pandas', 'Model dbt, zwłaszcza ephemeral', 'dbt run', 'Optymalizator Snowflake i EXPLAIN', 'Pruning mikropartycji', 'Result cache', 'Błąd kompilacji i błąd wykonania', 'Query Profile'
    ]);
    for (const row of cheat) expect(row[2].length, row[0]).toBeGreaterThan(20);
  });
  it('ma ilustrację albo tabelę w każdej części, kod w trzech językach i nazwy ustawień w ramkach', () => {
    for (const s of chapter.sections) expect(s.blocks.some(b => b.type === 'figure' || b.type === 'table' || b.type === 'tables'), s.id).toBe(true);
    const langs = new Set(chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'code' ? [b.lang] : [])));
    for (const lang of ['sql', 'python', 'plan']) expect(langs.has(lang as 'sql')).toBe(true);
    // Nazwy ustawień i trybów stoją w ramkach z dopowiedzeniami albo w części „Głębiej”, nie w głównym toku.
    const mainFlow = chapter.sections.flatMap(s => {
      const deepAt = s.blocks.findIndex(b => b.type === 'h3' && b.text.startsWith('Głębiej'));
      return (deepAt === -1 ? s.blocks : s.blocks.slice(0, deepAt)).flatMap(b => (b.type === 'p' ? [b.html] : b.type === 'list' ? b.items : []));
    }).join(' ');
    for (const detail of ['spark.sql.parquet.filterPushdown', 'MEMORY_AND_DISK_DESER', 'scaleUpFactor', 'try_cast', '3.2.0', 'Catalyst']) expect(mainFlow, detail).not.toContain(detail);
  });
  it('nowe źródła przebudowy są na liście', () => {
    const urls = chapter.sources.map(s => s.url);
    for (const url of [
      'https://spark.apache.org/docs/latest/api/python/getting_started/quickstart_df.html',
      'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.explain.html',
      'https://spark.apache.org/docs/latest/sql-ref-ansi-compliance.html',
      'https://docs.getdbt.com/docs/build/materializations',
      'https://docs.snowflake.com/en/sql-reference/sql/explain'
    ]) expect(urls).toContain(url);
  });
  it('nie mówi o sobie „lekcja” i nie używa haseł z dymkami, których PDF nie pokaże', () => {
    expect(JSON.stringify([chapter.lead, chapter.sections, chapter.keyPoints, chapter.glossary, chapter.misconceptions])).not.toMatch(/lekcj/i);
    expect(whole).not.toContain('<term');
  });
  it('nie używa strzałek, których nie ma w czcionkach osadzanych w PDF', () => {
    expect(whole).not.toMatch(/[→←↔⇒]/);
  });
  it('błędne przekonania nie powtarzają dosłownie tytułów ramek z treści', () => {
    const titles = chapter.sections.flatMap(s => s.blocks).flatMap(b => (b.type === 'callout' ? [b.title] : []));
    for (const m of chapter.misconceptions) for (const title of titles) expect(m.myth.includes(title) || title.includes(m.myth), m.myth).toBe(false);
  });
  // Tego rozdziału nie dotyczy test „treść główna krótsza od lekcji”. Po przebudowie to samodzielny podręcznik
  // od podstaw, bez limitu długości (decyzja Macieja z 2026-11-29), a nie skrót lekcji.
});
