import { meta } from '../spark/lazy-evaluation/lesson';
import { glossary, keyPoints, lead, misconceptions, sources, sourcesNote } from './spark-lazy-evaluation/closing';
import { ORDER } from './spark-lazy-evaluation/example';
import { planning } from './spark-lazy-evaluation/plan';
import { reuse } from './spark-lazy-evaluation/reuse';
import { surprises } from './spark-lazy-evaluation/surprises';
import { waiting } from './spark-lazy-evaluation/waiting';
import type { KbChapter, KbSection } from './types';

/**
 * Knowledge Base, rozdział: Transformations, Actions & Lazy Evaluation.
 *
 * Samodzielny podręcznik dla osoby, która zna SQL, Snowflake, dbt i pandas, a Sparka poznaje od zera.
 * Każdy mechanizm idzie drogą: problem, intuicja, mechanizm, a dopiero potem nazwy i szczegóły. Wyjątki,
 * nazwy ustawień i zakres (Apache Spark, Spark Connect, Databricks) są w ramkach z dopowiedzeniami.
 *
 * Treść jest podzielona na pliki w katalogu ./spark-lazy-evaluation:
 *   example.ts    dane przykładu (dziewięć subskrypcji), wyniki labów i kolejność części
 *   waiting.ts    części 1–3: dlaczego Spark czeka, transformacje i akcje, schemat przed akcją
 *   plan.ts       części 4–5: plan po optymalizacji, column pruning, predicate pushdown
 *   reuse.ts      części 6–7: druga akcja i cache
 *   surprises.ts  części 8–10: błędy, joby, nawyki i ściąga analogii
 *   closing.ts    wstęp, podsumowanie, słownik, błędne przekonania, źródła
 *
 * Skąd są fakty: docs/verified-facts.md, sekcje „Pomiary lokalne” (trzy laby z labs/lazy_evaluation),
 * „Dokumentacja” i „Knowledge Base, rozdział Transformations, Actions & Lazy Evaluation” z tabelą
 * „Przebudowa dydaktyczna”. Każdy wynik labu jest podany jako lokalny test z zakresem: PySpark 4.0.1
 * i 4.3.0, local[3], ustawienia domyślne, klasyczny PySpark. Wydruki labu i linie planów z explain()
 * są importowane z lekcji bez zmian. Ilustracje z wartościami dobranymi do przykładu są tak podpisane.
 *
 * Kod SQL i Python ma linie do 44 znaków (pilnuje tego test). W tekście nie ma strzałek: nie ma ich
 * w czcionkach osadzanych w PDF.
 */

const all: KbSection[] = [...waiting, ...planning, ...reuse, ...surprises];
/** Części w kolejności z example.ts. Z tej samej listy biorą się numery w odsyłaczach „część N”. */
const sections = ORDER.map(id => {
  const section = all.find(s => s.id === id);
  if (!section) throw new Error(`Brak części ${id}`);
  return section;
});

export const sparkLazyEvaluation: KbChapter = {
  id: 'spark-lazy-evaluation',
  area: 'spark',
  title: meta.title,
  subtitle: 'Dlaczego Spark nie wykonuje kodu wtedy, gdy go piszesz, co na tym zyskuje i czym za to płacisz, jeśli o tym zapomnisz. Tłumaczone od podstaw, przez to, co znasz z SQL, dbt i pandas.',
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
