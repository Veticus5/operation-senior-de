import { meta } from '../spark/fundamentals/lesson';
import { api } from './spark-fundamentals/api';
import { glossary, keyPoints, lead, misconceptions, sources, sourcesNote } from './spark-fundamentals/closing';
import { ORDER } from './spark-fundamentals/example';
import { limits } from './spark-fundamentals/limits';
import { problem } from './spark-fundamentals/problem';
import { roles } from './spark-fundamentals/roles';
import type { KbChapter, KbSection } from './types';

/**
 * Knowledge Base, rozdział: Apache Spark Fundamentals.
 *
 * Samodzielny podręcznik dla osoby, która zna SQL, pandas i hurtownię, a Sparka poznaje od zera. Kolejność
 * i przykłady są własne, niezależne od lekcji 00. Każdy mechanizm idzie drogą: problem, intuicja, mechanizm,
 * a dopiero potem nazwy i szczegóły. Jedna analogia (biuro z kierownikiem i pokojami pracowników) i jeden przykład
 * (12 zamówień w trzech kawałkach) wracają przez cały rozdział. Nazwy ustawień, wartości domyślne i wyjątki
 * są w ramkach z dopowiedzeniami.
 *
 * Treść jest podzielona na pliki w katalogu ./spark-fundamentals:
 *   example.ts  dane przykładów i kolejność części     problem.ts  części 1–2        roles.ts    części 3–5
 *   limits.ts   części 6 i 8                           api.ts      części 7, 9 i 10  closing.ts  wstęp i zakończenie
 *
 * Skąd są fakty: docs/verified-facts.md, sekcje „Lekcja 00”, „Knowledge Base, rozdział Apache Spark
 * Fundamentals” (z tabelą „Przebudowa dydaktyczna”) oraz „Lekcja 02” i „Lekcja 03” dla shuffle'u i etapów.
 * Wartości domyślne dotyczą Apache Spark 4.3.0. Tabele z liczbami są ilustracjami i tak są podpisane.
 * Wyniki z uruchomienia to wiersze z labs/interview_bank/spark_checks.py, każdy podany z zakresem.
 *
 * Kod ma linie do 44 znaków, żeby w PDF na telefon nie trzeba było go zawijać (pilnuje tego test).
 * W tekście nie ma strzałek: nie ma ich w czcionkach osadzanych w PDF.
 */

const all: KbSection[] = [...problem, ...roles, ...limits, ...api];
/** Części w kolejności z example.ts. Z tej samej listy biorą się numery w odsyłaczach „część N”. */
const sections = ORDER.map(id => {
  const section = all.find(s => s.id === id);
  if (!section) throw new Error(`Brak części ${id}`);
  return section;
});

export const sparkFundamentals: KbChapter = {
  id: 'spark-fundamentals',
  area: 'spark',
  title: meta.title,
  subtitle: 'Po co istnieje Spark, kto w nim wykonuje pracę, czym jest DataFrame i kiedy sięgnąć po Sparka zamiast po pandas albo hurtownię. Tłumaczone od podstaw, przez to, co znasz z pandas, SQL i Snowflake.',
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
