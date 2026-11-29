import type { KbChapter } from '../types';
import { part } from './example';

/** Wstęp i części zamykające rozdziału: podsumowanie, słownik, błędne przekonania, źródła. */

export const lead: KbChapter['lead'] = [
  `Ten rozdział jest dla kogoś, kto dobrze zna SQL, Snowflake, dbt i pandas, a Sparka dopiero poznaje. Tłumaczy jedną własność Sparka, która po pandas zaskakuje najbardziej: kod nie wykonuje się wtedy, gdy go piszesz, tylko wtedy, gdy poprosisz o wynik.`,
  `Kolejność jest taka jak przy wspólnej pracy. Najpierw problem i intuicja: dlaczego Spark w ogóle czeka (części ${part('linijka-po-linijce')}–${part('przed-akcja')}). Potem to, co na czekaniu zyskuje: plan, wycinanie kolumn i pomijanie danych (części ${part('plan-po-optymalizacji')}–${part('predicate-pushdown')}). Na końcu to, czym za czekanie płacisz, jeśli o nim zapomnisz: ponowne liczenie, cache, błędy daleko od winnej linijki i joby (części ${part('druga-akcja')}–${part('w-praktyce')}).`,
  `Przez cały rozdział wraca jeden mały przykład: plik z dziewięcioma subskrypcjami. Ramki „W Snowflake”, „W dbt” i „W pandas” łączą nowe z tym, co znasz, i mówią, gdzie analogia przestaje działać. Ramki z dopowiedzeniami zawierają wyjątki, nazwy ustawień i zakres. Przy pierwszym czytaniu można je pominąć.`,
  `Liczby pochodzą z lokalnych testów (<code>labs/lazy_evaluation</code>): PySpark 4.0.1 i 4.3.0, klasyczny PySpark w trybie <code>local[3]</code>, czyli jeden proces z trzema wątkami, ustawienia domyślne. To obserwacje, a nie gwarancje Sparka. O Spark Connect, Databricks i serverless tekst mówi tylko to, co podaje dokumentacja. Ilustracje z wartościami dobranymi do przykładu są tak podpisane.`
];

export const keyPoints: KbChapter['keyPoints'] = [
  `<b>DataFrame to plan, a nie dane.</b> Przepis, a nie gotowe danie. Transformacja dopisuje krok do planu i zwraca nowy DataFrame. Akcja żąda wyniku i dopiero ona uruchamia wykonanie.`,
  `<b>Spark czeka celowo.</b> Python podaje zapytanie po kawałku, więc tylko odkładając pracę, Spark może zobaczyć całość i zoptymalizować ją tak jak silnik SQL.`,
  `<b>Leniwość nie jest absolutna.</b> Schemat Spark potrafi odczytać od razu z opisu pliku Parquet. <code>inferSchema</code> dla CSV czyta dane, a <code>pivot</code> bez listy wartości liczy już przy definicji.`,
  `<b>Column pruning i predicate pushdown to dwie główne korzyści.</b> Pierwszą sprawdzasz w <code>ReadSchema</code>. Druga jest widoczna w <code>PushedFilters</code>, ale ta linia mówi tylko, co przekazano źródłu.`,
  `<b>Pushdown pomaga, gdy dane są ułożone po kolumnie z filtra.</b> W lokalnym teście skan oddał 46 138 wierszy dla danych posortowanych i 400 000 dla nieposortowanych, przy identycznym <code>PushedFilters</code>.`,
  `<b>Bez cache kolejna akcja może policzyć część albo całość planu od nowa.</b> W lokalnym teście trzy akcje przepuściły 9 wierszy przez filtr 27 razy. Wyjątek to ponowne użycie wyników shuffle'u.`,
  `<b>cache() to tymczasowa kopia.</b> Jest leniwy, wypełnia się partycjami, może zostać usunięty z pamięci, a wtedy Spark liczy od nowa. Wynik, który ma przetrwać, zapisuje się do tabeli.`,
  `<b>Błąd planu wychodzi od razu, błąd danych przy akcji albo wcale.</b> W Spark Classic zła nazwa kolumny daje błąd przy definicji. Zły rzut daje błąd dopiero wtedy, gdy akcja go wyliczy. W Spark Connect także sprawdzenie nazw jest odłożone.`,
  `<b>Akcja uruchamia wykonanie planu, a nie „jeden job”.</b> W lokalnym teście to samo <code>show()</code> dało 2 joby z AQE i 5 bez.`
];

const terms: KbChapter['glossary'] = [
  { term: 'Akcja', def: 'Operacja, która żąda wyniku i uruchamia wykonanie planu, na przykład <code>show</code>, <code>count</code>, <code>collect</code> albo zapis.' },
  { term: 'AQE (Adaptive Query Execution)', def: 'Mechanizm, który poprawia plan w trakcie wykonania, kiedy Spark zna już prawdziwe rozmiary danych. W Apache Spark domyślnie włączony od wersji 3.2.0.' },
  { term: 'cache()', def: 'Prośba o zapamiętanie wyniku DataFrame na czas sesji. Leniwa: dane trafiają do cache przy akcji, partycja po partycji. Spark może je usunąć z pamięci i policzyć od nowa.' },
  { term: 'Column pruning', def: 'Wycinanie niepotrzebnych kolumn. Optymalizator ustala, których kolumn zapytanie naprawdę potrzebuje, i tylko o nie prosi źródło.' },
  { term: 'DataFrame', def: 'Tabela z nazwanymi kolumnami opisana planem: skąd wziąć dane i co z nimi zrobić. Sam nie przechowuje wyniku.' },
  { term: 'explain()', def: 'Metoda DataFrame, która wypisuje plan zapytania jeszcze przed wykonaniem.' },
  { term: 'Job', def: 'Porcja pracy, którą Spark faktycznie wysyła do wykonania, zwykle w odpowiedzi na akcję. Każdy job widać w Spark UI.' },
  { term: 'Lazy evaluation', def: 'Strategia odkładania przetwarzania wierszy do chwili, gdy akcja zażąda wyniku. Dzięki niej Spark widzi całe zapytanie przed wykonaniem.' },
  { term: 'Optymalizator', def: 'Część Sparka, która przepisuje plan na równoważny, ale tańszy: wycina kolumny, przesuwa filtry bliżej źródła, dopisuje brakujące warunki. W materiałach o Sparku nazywa się Catalyst.' },
  { term: 'Parquet', def: 'Format pliku, w którym dane leżą kolumnami. Na końcu pliku jest opis zawartości: kolumny, typy i statystyki grup wierszy.' },
  { term: 'Partycja', def: 'Kawałek danych, który Spark liczy osobno. To nie to samo co partycja tabeli w hurtowni.' },
  { term: 'Plan fizyczny', def: 'Opis tego, jakimi operacjami Spark policzy zapytanie. Zaczyna się od skanu źródła.' },
  { term: 'Plan logiczny', def: 'Opis tego, co trzeba policzyć: źródło, filtry, wybór kolumn, agregacje. Czyta się go od dołu.' },
  { term: 'Predicate pushdown', def: 'Przekazanie warunku filtra do źródła danych, żeby mogło odrzucić część danych przed oddaniem ich Sparkowi. Czy cokolwiek zostanie pominięte, zależy od źródła i ułożenia danych.' },
  { term: 'PushedFilters', def: 'Linia skanu w planie fizycznym. Wymienia warunki przekazane źródłu. Nie mówi, ile danych pominięto.' },
  { term: 'ReadSchema', def: 'Linia skanu w planie fizycznym. Wymienia kolumny, o które Spark poprosił plik.' },
  { term: 'Row group', def: 'Grupa wierszy w pliku Parquet, zapisana jako całość. Plik może przechowywać dla niej najmniejszą i największą wartość każdej kolumny.' },
  { term: 'Schemat', def: 'Lista kolumn i ich typów. Spark potrzebuje jej, żeby sprawdzić plan, zanim dotknie danych.' },
  { term: 'Shuffle', def: 'Przetasowanie wierszy między partycjami, na przykład po to, żeby te same klucze spotkały się w jednym miejscu. Jego wynik trafia do plików na dysku.' },
  { term: 'Spark Classic', def: 'Klasyczny sposób pracy ze Sparkiem, w którym Twój program sam buduje i sprawdza plan. Tak działają laby tego tematu.' },
  { term: 'Spark Connect', def: 'Sposób łączenia się ze Sparkiem, w którym Twój program jest klientem i wysyła plan do serwera. Sprawdzenie planu jest odłożone do akcji albo do pytania o schemat.' },
  { term: 'Spark UI', def: 'Strona diagnostyczna działającej aplikacji Sparka. Pokazuje joby, ich etapy i plany zapytań.' },
  { term: 'Stage', def: 'Etap joba: część pracy, którą Spark wykonuje bez przetasowania wierszy między partycjami.' },
  { term: 'Transformacja', def: 'Operacja, która dopisuje krok do planu i zwraca nowy DataFrame, na przykład <code>filter</code>, <code>select</code> albo <code>groupBy</code>.' },
  { term: 'Tryb ANSI', def: 'Ustawienie, przy którym Spark trzyma się ścisłych reguł SQL: nieudany rzut typu kończy się błędem zamiast cichego NULL.' },
  { term: 'UDF', def: 'Własna funkcja, tutaj w Pythonie, którą Spark wywołuje dla każdego wiersza. Optymalizator nie widzi, co jest w środku.' }
];
/** Słownik jest alfabetyczny według polskich reguł. Sortowanie tutaj, żeby dopisanie hasła nie wymagało szukania miejsca. */
export const glossary: KbChapter['glossary'] = [...terms].sort((a, b) => a.term.localeCompare(b.term, 'pl'));

export const misconceptions: KbChapter['misconceptions'] = [
  { myth: 'PySpark działa jak pandas, tylko na większych danych.', fact: 'Kod wygląda podobnie, ale pandas liczy każdą linijkę od razu i trzyma dane w pamięci. Spark zapisuje plan i liczy dopiero przy akcji.' },
  { myth: 'Transformacje wykonują się w tle, zanim wywołam akcję.', fact: 'Zwykłe transformacje nie przetwarzają wierszy, dopóki nie ma akcji. Dopisują tylko krok do planu.' },
  { myth: 'Przed akcją Spark niczego nie czyta.', fact: 'Schemat potrafi odczytać od razu z opisu pliku. <code>inferSchema</code> dla CSV czyta dane, a <code>pivot</code> bez listy wartości liczy już przy definicji.' },
  { myth: 'DataFrame to dane wczytane do pamięci.', fact: 'To plan zapytania. Wynik powstaje przy akcji i domyślnie nie jest przechowywany.' },
  { myth: 'groupBy i orderBy coś liczą, więc są akcjami.', fact: 'To transformacje. Ich koszt, często duży, pojawia się dopiero wtedy, gdy akcja wykona plan.' },
  { myth: 'Bez select Spark czyta wszystkie kolumny.', fact: 'Dla formatu kolumnowego optymalizator sam wycina zbędne kolumny. W lokalnym teście zapytanie bez <code>select</code> poprosiło plik Parquet o 3 kolumny z 4. Dla CSV Spark czyta całe linie.' },
  { myth: 'Skoro filtr jest w PushedFilters, Spark przeczytał mniej danych.', fact: 'Ta linia mówi, co przekazano źródłu. W lokalnym teście była identyczna, gdy skan oddał 46 138 wierszy i gdy oddał wszystkie 400 000.' },
  { myth: 'Każda akcja liczy wszystko od nowa.', fact: 'Może, ale nie musi. Spark bywa w stanie użyć ponownie wyników shuffle\'u, a po <code>cache()</code> czyta zapamiętane partycje.' },
  { myth: 'cache() to akcja: od razu liczy i zapisuje wynik.', fact: 'Jest leniwy. W lokalnym teście licznik po samym <code>cache()</code> pokazywał 0. Dane trafiają do cache przy akcji i tylko w tej części, którą akcja policzyła.' },
  { myth: 'cache() działa jak tabela albo jak result cache w Snowflake.', fact: 'To tymczasowa kopia na czas sesji, włączana ręcznie. Spark może ją usunąć z pamięci i policzyć od nowa. Trwały wynik daje zapis do tabeli.' },
  { myth: 'Jeśli definicja przeszła bez błędu, kod jest poprawny.', fact: 'Przy definicji Spark Classic sprawdza tylko zgodność planu ze schematem. Błąd w danych, na przykład zły rzut, wychodzi dopiero wtedy, gdy akcja wyliczy to wyrażenie.' },
  { myth: 'Jeśli akcja przeszła bez błędu, dane są poprawne.', fact: 'Akcja wylicza tylko te wyrażenia, których potrzebuje. W lokalnym teście <code>count()</code> przeszło na DataFrame z wadliwym rzutem, bo optymalizator wyciął tę kolumnę.' },
  { myth: 'Zła nazwa kolumny zawsze daje błąd od razu.', fact: 'W Spark Classic tak. W Spark Connect, z którego korzysta serverless w Databricks, sprawdzenie nazw jest odłożone do akcji albo do pytania o schemat.' },
  { myth: 'Jedna akcja to zawsze jeden job.', fact: 'Akcja uruchamia wykonanie planu. Liczba jobów zależy od planu, wersji i konfiguracji. W lokalnym teście to samo <code>show()</code> dało 2 joby z AQE i 5 bez.' }
];

export const sourcesNote =
  'Fakty z dokumentacji i wyniki labów są spisane w docs/verified-facts.md: sekcja „Pomiary lokalne” (lazy_lab.py, lazy_conditions_lab.py, pushdown_lab.py; PySpark 4.0.1 i 4.3.0, local[3], ustawienia domyślne), sekcja „Dokumentacja” oraz sekcja o tym rozdziale z tabelą „Przebudowa dydaktyczna”. Strony Apache Spark były w dniu sprawdzenia dokumentacją wersji 4.3.0. Strony Databricks, Snowflake i dbt nie mają numeru wersji, więc obowiązuje data sprawdzenia.';

export const sources: KbChapter['sources'] = [
  { label: 'PySpark: Quickstart, DataFrame', url: 'https://spark.apache.org/docs/latest/api/python/getting_started/quickstart_df.html' },
  { label: 'Spark: RDD Programming Guide', url: 'https://spark.apache.org/docs/latest/rdd-programming-guide.html' },
  { label: 'Spark: Eager vs Lazy, Spark Connect vs Spark Classic', url: 'https://spark.apache.org/docs/latest/spark-connect-gotchas.html' },
  { label: 'PySpark: DataFrame.explain', url: 'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.explain.html' },
  { label: 'PySpark: DataFrame.cache', url: 'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.cache.html' },
  { label: 'PySpark: DataFrame.persist', url: 'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.persist.html' },
  { label: 'PySpark: DataFrame.show', url: 'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.show.html' },
  { label: 'PySpark: GroupedData.count', url: 'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.GroupedData.count.html' },
  { label: 'PySpark: GroupedData.pivot', url: 'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.GroupedData.pivot.html' },
  { label: 'Spark: Parquet Files', url: 'https://spark.apache.org/docs/latest/sql-data-sources-parquet.html' },
  { label: 'Spark: CSV Files', url: 'https://spark.apache.org/docs/latest/sql-data-sources-csv.html' },
  { label: 'Spark: ANSI Compliance', url: 'https://spark.apache.org/docs/latest/sql-ref-ansi-compliance.html' },
  { label: 'Spark: Performance Tuning', url: 'https://spark.apache.org/docs/latest/sql-performance-tuning.html' },
  { label: 'Spark: Submitting Applications', url: 'https://spark.apache.org/docs/latest/submitting-applications.html' },
  { label: 'Databricks: Serverless limitations', url: 'https://docs.databricks.com/aws/en/compute/serverless/limitations' },
  { label: 'dbt: Materializations', url: 'https://docs.getdbt.com/docs/build/materializations' },
  { label: 'dbt: compile command', url: 'https://docs.getdbt.com/reference/commands/compile' },
  { label: 'Snowflake: EXPLAIN', url: 'https://docs.snowflake.com/en/sql-reference/sql/explain' },
  { label: 'Snowflake: Micro-partitions & Data Clustering', url: 'https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions' },
  { label: 'Snowflake: Using Persisted Query Results', url: 'https://docs.snowflake.com/en/user-guide/querying-persisted-results' },
  { label: 'Snowflake: Query Profile', url: 'https://docs.snowflake.com/en/user-guide/ui-snowsight-activity' }
];
