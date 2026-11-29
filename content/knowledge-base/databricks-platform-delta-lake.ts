import { meta } from '../databricks/platform-delta-lake/lesson';
import { glossary, keyPoints, lead, misconceptions, sources, sourcesNote } from './databricks/closing';
import { comparison } from './databricks/comparison';
import { correctness } from './databricks/correctness';
import { ORDER } from './databricks/example';
import { foundations } from './databricks/foundations';
import { history } from './databricks/history';
import { performance } from './databricks/performance';
import { pipelines } from './databricks/pipelines';
import { platform } from './databricks/platform';
import { tableLife } from './databricks/table-life';
import type { KbChapter, KbSection } from './types';

/**
 * Knowledge Base, rozdział: Databricks Platform & Delta Lake.
 *
 * Samodzielny podręcznik dla osoby, która zna hurtownię (Snowflake, SQL, dbt), a Databricks i Delta Lake poznaje
 * od zera. Kolejność i przykłady są własne, niezależne od lekcji 08: najpierw mapa całości, potem jedna tabela
 * Delta od środka, poprawność zapisów, historia, wydajność, platforma, pipeline'y i porównanie platform.
 * Każdy mechanizm idzie drogą: problem, intuicja, mechanizm, a dopiero potem nazwy i szczegóły. Wyjątki,
 * parametry i wersje Databricks Runtime są w ramkach z dopowiedzeniami i w tabeli wersji w ostatniej części.
 *
 * Treść jest podzielona na pliki w katalogu ./databricks, po jednym na grupę części:
 *   example.ts      dane przykładów (sklep i tabela orders) oraz kolejność części
 *   foundations.ts  część 1         table-life.ts   części 2–4      correctness.ts  części 5–7
 *   history.ts      część 8         performance.ts  części 9–10     platform.ts     części 11–13
 *   pipelines.ts    części 14–16    comparison.ts   części 17–18    closing.ts      wstęp i zakończenie
 *
 * Skąd są fakty: docs/verified-facts.md, sekcje „Lekcja 08”, „Knowledge Base, rozdział Databricks Platform &
 * Delta Lake” (z tabelą „Przebudowa dydaktyczna”) i, dla analogii, „Lekcja 10”.
 * Temat NIE MA labu (repozytorium nie ma zależności delta-spark), więc rozdział NIE PODAJE pomiarów.
 * Liczby w ilustracjach i tabelach pochodzą z example.ts, są dobrane do przykładu i tak są podpisane.
 * Liczby z dokumentacji są podpisane jako liczby z dokumentacji. Test chapter.test.ts sprawdza jedne i drugie.
 *
 * Kod SQL, YAML i Python ma linie do 44 znaków, żeby w PDF na telefon nie trzeba było go zawijać (pilnuje tego test).
 * W tekście nie ma strzałek: nie ma ich w czcionkach osadzanych w PDF.
 */

const all: KbSection[] = [...foundations, ...tableLife, ...correctness, ...history, ...performance, ...platform, ...pipelines, ...comparison];
/** Części w kolejności z example.ts. Z tej samej listy biorą się numery w odsyłaczach „część N”. */
const sections = ORDER.map(id => {
  const section = all.find(s => s.id === id);
  if (!section) throw new Error(`Brak części ${id}`);
  return section;
});

export const databricksPlatformDeltaLake: KbChapter = {
  id: 'databricks-platform-delta-lake',
  area: 'databricks',
  title: 'Databricks Platform & Delta Lake',
  subtitle: 'Od plików w chmurze do platformy: skąd katalog z plikami Parquet bierze transakcje, wersje i MERGE, i co Databricks dokłada wokół tabel. Tłumaczone od podstaw, przez to, co znasz ze Snowflake i dbt.',
  lessonId: meta.id,
  checked: '2026-11-29',
  lead,
  sections,
  keyPoints,
  glossary,
  misconceptions,
  sourcesNote,
  sources
};
