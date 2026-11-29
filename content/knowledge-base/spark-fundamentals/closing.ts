import type { KbChapter } from '../types';
import { part } from './example';

/** Wstęp i części zamykające rozdziału: podsumowanie, słownik, błędne przekonania, źródła. */

export const lead: KbChapter['lead'] = [
  `Ten rozdział jest dla kogoś, kto dobrze zna SQL, pandas i hurtownię taką jak Snowflake, a Sparka widzi po raz pierwszy. Buduje model, na którym stoi cała dalsza wiedza o Sparku: po co ten silnik istnieje, kto w nim wykonuje pracę i jak nazywają się części, które hurtownia przed Tobą ukrywa.`,
  `Idziemy od problemu do nazw. Najpierw skrypt w pandas, któremu kończy się pamięć (część ${part('jedna-maszyna')}). Potem biuro z kierownikiem i pracownikami, które posłuży za analogię do końca rozdziału (części ${part('silnik-rozproszony')}–${part('awarie')}). Na końcu to, jak się ze Sparkiem rozmawia, co wolno ściągać do siebie i kiedy w ogóle po niego sięgać (części ${part('dataframe')}–${part('wybor-narzedzia')}).`,
  `Przykład jest jeden: wymyślony sklep, 12 zamówień i dzienny przychód. Ramki „W Snowflake”, „W pandas” i „W dbt” łączą nowe z tym, co znasz, i mówią, gdzie analogia przestaje działać. Ramki z dopowiedzeniami zawierają nazwy ustawień, wartości domyślne i wyjątki. Przy pierwszym czytaniu można je pominąć.`,
  `Wartości domyślne dotyczą Apache Spark 4.3.0. Platformy zbudowane na Sparku mogą mieć inne i tekst mówi o tym tam, gdzie ma to znaczenie. Liczby w tabelach i ilustracjach są dobrane do przykładu. Wyniki z uruchomienia pochodzą z lokalnych testów i zawsze mają podane, na czym je sprawdzono.`
];

export const keyPoints: KbChapter['keyPoints'] = [
  `<b>Granicą pandas jest pamięć jednej maszyny.</b> W zwykłym użyciu wczytuje cały zbiór do pamięci jednego procesu. Liczenie w kawałkach zdejmuje tę granicę, ale ktoś musi kawałki rozdać i złożyć ich wyniki.`,
  `<b>Część pracy da się zrobić na każdym kawałku osobno, a część wymaga spotkania.</b> Filtr liczy się niezależnie. Suma na dzień wymaga zestawienia wyników z wielu kawałków.`,
  `<b>Apache Spark to silnik obliczeń rozproszonych, a nie magazyn danych.</b> Czyta dane ze źródła, najczęściej z plików w Twoim storage, i tam zapisuje wyniki. Ten sam silnik obsługuje SQL, DataFrame'y, streaming i machine learning.`,
  `<b>Cztery role.</b> Partycja to kawałek danych. Task to przeliczenie jednej partycji w ramach etapu. Executor wykonuje taski. Driver układa plan i rozdaje taski.`,
  `<b>Równoległość ograniczają dwie liczby naraz.</b> W etapie tasków jest tyle, ile partycji. Naraz działa ich najwyżej tyle, ile jest wolnych rdzeni, i nigdy więcej, niż jest tasków.`,
  `<b>Shuffle to spotkanie wierszy z różnych partycji.</b> Przegrupowuje dane, wyznacza granicę między etapami i jest najdroższą częścią zapytania. Grupowanie i join zwykle go wymagają, ale nie zawsze.`,
  `<b>Awarię Spark obsługuje na poziomie taska.</b> Nieudany task jest ponawiany, a utracona partycja liczona od nowa. Ponawianie ma limit i nie chroni drivera.`,
  `<b>Driver ma ograniczoną pamięć.</b> <code>collect()</code> i <code>toPandas()</code> ściągają do niego cały wynik. Duży wynik zapisuj do storage, a do podglądu używaj <code>take(n)</code> albo <code>show()</code>.`,
  `<b>DataFrame to opis tabeli, a nie dane.</b> Każda operacja dopisuje krok do opisu, a liczenie wierszy rusza dopiero przy zapisie albo prośbie o wynik. SQL i DataFrame wykonuje ten sam silnik.`,
  `<b>Silnik, API, platforma.</b> Apache Spark liczy. PySpark opisuje zapytanie w Pythonie. Databricks uruchamia Sparka za Ciebie i dokłada własne elementy. Wartość domyślna Apache Spark nie musi obowiązywać w Databricks ani na serverless. Tryb lokalny to jeden proces z wątkami, bez executorów.`,
  `<b>Narzędzie dobiera się do zadania.</b> Ile jest danych, gdzie leżą i czy wystarczy SQL. Mało danych: pandas. Dane w hurtowni i SQL: hurtownia. Pliki w storage, własny kod, streaming albo ML: Spark.`
];

const terms: KbChapter['glossary'] = [
  { term: 'Aplikacja', def: 'Jedno uruchomienie Twojego programu w Sparku: jeden driver i jego executory.' },
  { term: 'Apache Spark', def: 'Silnik open source do przetwarzania danych na wielu maszynach naraz. Planuje zapytanie i wykonuje je na driverze i executorach. Nie przechowuje danych.' },
  { term: 'AQE (Adaptive Query Execution)', def: 'Mechanizm Sparka, który poprawia plan w trakcie wykonania, na przykład skleja małe partycje po shuffle\'u.' },
  { term: 'Databricks', def: 'Komercyjna platforma zbudowana na Apache Spark. Uruchamia klastry za użytkownika i dokłada własne elementy, między innymi notebooki, joby i silnik Photon.' },
  { term: 'DataFrame', def: 'Tabela z nazwanymi kolumnami i typami, opisana kodem. To opis danych i kroków do wykonania, a nie wiersze wczytane do pamięci programu.' },
  { term: 'Driver', def: 'Proces z Twoim programem. Układa plan, dzieli go na taski, rozsyła je executorom i odbiera ich statusy oraz to, co każesz ściągnąć.' },
  { term: 'Dynamiczna alokacja', def: 'Ustawienie, przy którym Spark dokłada executory, gdy taski czekają w kolejce, i usuwa bezczynne. W Apache Spark domyślnie wyłączone.' },
  { term: 'Etap (stage)', def: 'Część joba, którą da się policzyć bez przegrupowania danych między partycjami. W ramach etapu jeden task liczy jedną partycję.' },
  { term: 'Executor', def: 'Proces roboczy na maszynie klastra. Wykonuje taski: czyta dane i liczy.' },
  { term: 'Job', def: 'Obliczenie uruchomione po to, żeby dostać wynik, na przykład zapisać go albo ściągnąć. Dzieli się na etapy, a etapy na taski.' },
  { term: 'JVM', def: 'Maszyna wirtualna Javy: środowisko, w którym działają procesy silnika Sparka. Kod w Pythonie steruje nimi z zewnątrz.' },
  { term: 'Klaster', def: 'Grupa maszyn, które pracują razem nad jednym obliczeniem.' },
  { term: 'Menedżer klastra (cluster manager)', def: 'Usługa, która przydziela aplikacjom maszyny i zasoby. Spark działa z Kubernetes, z Hadoop YARN i z własnym trybem Standalone.' },
  { term: 'pandas API on Spark', def: 'API w stylu pandas, które wykonuje się na silniku Sparka. Dane leżą na wielu maszynach, więc nie wszystko działa jak w zwykłym pandas.' },
  { term: 'Partycja (partition)', def: 'Kawałek danych, który Spark przetwarza jednym taskiem w ramach etapu. To nie to samo co partycja tabeli w hurtowni.' },
  { term: 'Photon', def: 'Własny silnik zapytań Databricks, zgodny z API Sparka.' },
  { term: 'Przetwarzanie rozproszone', def: 'Liczenie na wielu maszynach naraz: każda dostaje swoje kawałki danych, a silnik rozdaje pracę, składa wyniki i powtarza to, co przepadło.' },
  { term: 'PySpark', def: 'API Sparka w Pythonie. Python opisuje zapytanie, a liczy je silnik.' },
  { term: 'Rdzeń', def: 'Jednostka mocy obliczeniowej executora. Na jednym rdzeniu domyślnie działa jeden task naraz.' },
  { term: 'Serverless', def: 'Wariant Databricks, w którym nie konfigurujesz maszyn. Udostępnia tylko API Spark Connect.' },
  { term: 'Shuffle', def: 'Przegrupowanie danych między partycjami, na przykład po to, żeby wiersze z tym samym kluczem trafiły w jedno miejsce. Wyznacza granicę między etapami.' },
  { term: 'Spark Connect', def: 'Tryb, w którym Twój program jest klientem i wysyła opis zapytania do serwera, a driver działa po stronie serwera. Wyniki wracają do klienta.' },
  { term: 'SQL warehouse', def: 'Zasób obliczeniowy Databricks do zapytań SQL.' },
  { term: 'Storage', def: 'Miejsce, w którym leżą pliki z danymi, na przykład S3. Spark czyta z niego dane i tam zapisuje wyniki.' },
  { term: 'Suma częściowa', def: 'Wynik agregacji policzony w obrębie jednej partycji, przed złożeniem z wynikami pozostałych partycji.' },
  { term: 'Task', def: 'Najmniejsza jednostka pracy w Sparku: przeliczenie jednej partycji w ramach jednego etapu. Domyślnie zajmuje jeden rdzeń.' },
  { term: 'Tryb lokalny (local[N])', def: 'Cały Spark w jednym procesie na Twojej maszynie, z N wątkami roboczymi. Nie ma osobnych procesów executorów.' },
  { term: 'UDF', def: 'User-defined function: własna funkcja, na przykład w Pythonie. Dla funkcji Pythona executory uruchamiają osobne procesy Pythona.' },
  { term: 'Virtual warehouse', def: 'Klaster obliczeniowy w Snowflake, który wykonuje zapytania SQL. Wybierasz tylko jego rozmiar.' }
];
/** Słownik jest alfabetyczny według polskich reguł. */
export const glossary: KbChapter['glossary'] = [...terms].sort((a, b) => a.term.localeCompare(b.term, 'pl'));

export const misconceptions: KbChapter['misconceptions'] = [
  { myth: 'Liczba partycji to liczba tasków działających jednocześnie.', fact: 'Partycje wyznaczają liczbę tasków w etapie. Naraz działa ich najwyżej tyle, ile jest wolnych rdzeni.' },
  { myth: 'Więcej executorów zawsze przyspiesza zapytanie.', fact: 'Gdy w etapie tasków jest mniej niż rdzeni, dodatkowe rdzenie stoją bez pracy. Wtedy ograniczeniem są partycje. W innym etapie tego samego joba może być odwrotnie.' },
  { myth: 'Driver nigdy nie przetwarza danych.', fact: 'Zebrane wyniki trafiają właśnie do niego. W Apache Spark driver przygotowuje też małą tabelę, którą rozsyła executorom przy joinie, a bardzo małe zapytanie potrafi policzyć sam.' },
  { myth: 'local[3] to trzy executory.', fact: 'To jeden proces Sparka z trzema wątkami roboczymi. Osobnych procesów executorów w trybie lokalnym nie ma.' },
  { myth: 'Spark i Databricks to to samo, a PySpark to osobny silnik napisany w Pythonie.', fact: 'Spark to silnik, PySpark to jego API w Pythonie, a Databricks to platforma zbudowana na Sparku, z własnymi wartościami domyślnymi i funkcjami.' },
  { myth: 'W PySparku dane liczy Python.', fact: 'Operacje na DataFrame wykonuje silnik w JVM. W Pythonie na executorach wykonują się tylko własne funkcje Pythona, na przykład UDF.' },
  { myth: 'Spark przechowuje dane tak jak hurtownia.', fact: 'Spark to silnik obliczeń. Dane leżą poza nim, najczęściej w plikach w Twoim storage, a za ich format odpowiadasz Ty.' },
  { myth: 'Partycja w Sparku to partycja tabeli.', fact: 'Partycja w Sparku to kawałek danych w trakcie obliczeń. Partycja tabeli to podział danych na dysku.' },
  { myth: 'Przy czytaniu plików partycja nigdy nie przekroczy 128 MB i tyle też zajmie w pamięci.', fact: '128 MB to domyślny limit bajtów pakowanych do partycji przy planowaniu odczytu plików. Nie ogranicza partycji w ogóle ani zużycia pamięci.' },
  { myth: 'Każdy join i każde grupowanie oznacza shuffle.', fact: 'Zwykle tak, ale nie zawsze. Mała tabela może zostać rozesłana do executorów w całości, a dane bywają już podzielone po kluczu.' },
  { myth: 'Przy grupowaniu przez shuffle przechodzą wszystkie wiersze.', fact: 'Przy sumie każdy task najpierw liczy sumy częściowe w swojej partycji i to one zmieniają miejsce. W lokalnym teście ze 100 000 wierszy do shuffle\'u trafiło 150 rekordów. Join przesłał wszystkie.' },
  { myth: 'Awaria executora kończy zapytanie.', fact: 'Zwykle je spowalnia. Taski są ponawiane, a utracone partycje liczone od nowa. Job zostaje przerwany dopiero po serii kolejnych porażek tego samego taska albo na innej, osobnej ścieżce awarii.' },
  { myth: 'DataFrame to dane wczytane do pamięci, jak w pandas.', fact: 'Nazwa jest ta sama, obiekt inny. DataFrame w Sparku to opis danych i kroków. Wiersze liczą executory, nie ma indeksu jak w pandas, a <code>toPandas()</code> ściąga wszystko do drivera.' },
  { myth: 'Hurtownia nie jest rozproszona, więc Spark jest z definicji szybszy.', fact: 'Snowflake też liczy zapytania na klastrze, tylko go nie pokazuje. Przeniesienie danych do Sparka to drugi system do utrzymania, więc potrzebny jest konkretny powód: własny kod, streaming albo otwarty format w Twoim storage.' },
  { myth: 'Dużo danych, więc Spark.', fact: 'Kilkaset gigabajtów ustrukturyzowanych danych i transformacje w SQL to zwykłe zadanie dla hurtowni. Najpierw pytania: ile jest danych, gdzie leżą i czy wystarczy SQL.' }
];

export const sourcesNote =
  'Fakty pochodzą z oficjalnej dokumentacji i są spisane w docs/verified-facts.md: w sekcji „Lekcja 00”, w sekcji o tym rozdziale (tabela „Przebudowa dydaktyczna”) oraz, dla shuffle\'u i etapów, w sekcjach „Lekcja 02” i „Lekcja 03”. Strony Apache Spark i PySpark były w dniu sprawdzenia dokumentacją wersji 4.3.0, a strona pandas wersji 3.1.1. Strony Databricks i Snowflake nie mają numeru wersji, więc obowiązuje data sprawdzenia. Wyniki lokalnych testów pochodzą z labs/interview_bank/spark_checks.py (PySpark 4.0.1 i 4.3.0, local[3]) i pokazują zasadę, a nie zachowanie klastra.';

export const sources: KbChapter['sources'] = [
  { label: 'Spark: Overview', url: 'https://spark.apache.org/docs/latest/index.html' },
  { label: 'Spark: Cluster Mode Overview', url: 'https://spark.apache.org/docs/latest/cluster-overview.html' },
  { label: 'Spark: RDD Programming Guide', url: 'https://spark.apache.org/docs/latest/rdd-programming-guide.html' },
  { label: 'Spark: Configuration', url: 'https://spark.apache.org/docs/latest/configuration.html' },
  { label: 'Spark: Performance Tuning', url: 'https://spark.apache.org/docs/latest/sql-performance-tuning.html' },
  { label: 'Spark: Job Scheduling', url: 'https://spark.apache.org/docs/latest/job-scheduling.html' },
  { label: 'Spark: Submitting Applications', url: 'https://spark.apache.org/docs/latest/submitting-applications.html' },
  { label: 'Spark: SQL Programming Guide', url: 'https://spark.apache.org/docs/latest/sql-programming-guide.html' },
  { label: 'Spark: Data Sources', url: 'https://spark.apache.org/docs/latest/sql-data-sources.html' },
  { label: 'Spark: Spark Connect Overview', url: 'https://spark.apache.org/docs/latest/spark-connect-overview.html' },
  { label: 'PySpark: Overview', url: 'https://spark.apache.org/docs/latest/api/python/index.html' },
  { label: 'PySpark: Quickstart DataFrame', url: 'https://spark.apache.org/docs/latest/api/python/getting_started/quickstart_df.html' },
  { label: 'PySpark: Debugging PySpark', url: 'https://spark.apache.org/docs/latest/api/python/development/debugging.html' },
  { label: 'PySpark: pandas API on Spark, best practices', url: 'https://spark.apache.org/docs/latest/api/python/tutorial/pandas_on_spark/best_practices.html' },
  { label: 'Apache Spark: History', url: 'https://spark.apache.org/history.html' },
  { label: 'Apache Spark: Research', url: 'https://spark.apache.org/research.html' },
  { label: 'apache/spark, PR #21899', url: 'https://github.com/apache/spark/pull/21899' },
  { label: 'apache/spark: DAGScheduler (v4.0.1)', url: 'https://github.com/apache/spark/blob/v4.0.1/core/src/main/scala/org/apache/spark/scheduler/DAGScheduler.scala' },
  { label: 'Databricks: PySpark', url: 'https://docs.databricks.com/aws/en/pyspark/' },
  { label: 'Databricks: Apache Spark overview', url: 'https://docs.databricks.com/aws/en/spark/' },
  { label: 'Databricks: Photon', url: 'https://docs.databricks.com/aws/en/compute/photon' },
  { label: 'Databricks: SQL warehouses', url: 'https://docs.databricks.com/aws/en/compute/sql-warehouse/' },
  { label: 'Databricks: Serverless limitations', url: 'https://docs.databricks.com/aws/en/compute/serverless/limitations' },
  { label: 'pandas: Scaling to large datasets', url: 'https://pandas.pydata.org/docs/user_guide/scale.html' },
  { label: 'Snowflake: Key concepts and architecture', url: 'https://docs.snowflake.com/en/user-guide/intro-key-concepts' },
  { label: 'Snowflake: Overview of warehouses', url: 'https://docs.snowflake.com/en/user-guide/warehouses-overview' }
];
