import { deeper, figure, h3, known, list, p, python, sql, steps, table, warn, yaml } from '../blocks';
import type { KbSection } from '../types';
import { cdf, cdfChanges, part, uc } from './example';

/** Części 14–16: budowanie i utrzymywanie pipeline'ów. CDF, Lakeflow, medallion, bundles, CI/CD, monitoring. */

const changeRows = cdfChanges.map(c => [[c.row.id, c.row.customer, c.row.status, c.row.amount].join(', '), `<code>${c.type}</code>`, String(c.version)]);
const landing = `/Volumes/${uc.catalog}/sales/landing/orders`;
const ref = (...ids: Parameters<typeof part>[0][]) => (ids.length === 1 ? `część ${part(ids[0])}` : `części ${ids.map(part).join(' i ')}`);

export const pipelines: KbSection[] = [
  {
    id: 'change-data-feed',
    title: 'Change Data Feed: co się zmieniło od ostatniego razu',
    blocks: [
      p(`Znamy już tabelę od środka i platformę wokół niej. Zostało złożyć z tego pipeline, czyli ciąg tabel, w którym każda następna powstaje z poprzedniej. Pierwszy kłopot pojawia się od razu.`),
      p(`Job, który zasila następną tabelę, nie chce co godzinę czytać całej tabeli <code>orders</code>. Chce tylko wierszy zmienionych od ostatniego razu. W dbt znasz ten problem z modeli incremental: filtr „weź tylko nowsze niż to, co już mam”.`),
      p(`Time travel tego nie załatwi. Zwraca całą tabelę w danej wersji, więc różnicę między wersjami trzeba by liczyć samemu, porównując dwie pełne kopie.`),
      h3('Zmiany podane wprost'),
      p(`<b>Change Data Feed</b> (CDF) podaje tę różnicę gotową: wiersze, które zmieniły się między wskazanymi wersjami, z informacją, co się z każdym stało. Zapytajmy o zmiany z commitów ${cdf.from} (UPDATE) i ${cdf.to} (DELETE) tabeli <code>orders</code> z części ${part('log-transakcyjny')}.`),
      sql(`SELECT * FROM\n  table_changes('orders', ${cdf.from}, ${cdf.to});`),
      table(
        ['Wiersz', '_change_type', '_commit_version'],
        changeRows,
        `Ilustracja: tak wyglądałby wynik, gdyby CDF był włączony przed commitem ${cdf.from}. Kolumna _commit_timestamp pominięta.`
      ),
      p(`Każda zmiana ma typ: <code>insert</code>, <code>delete</code> albo para <code>update_preimage</code> i <code>update_postimage</code>, czyli wiersz przed zmianą i po niej. W tabeli widać obie sytuacje. Zmiana statusu Borysa to dwa wiersze, a usunięcie zamówienia Emila to jeden.`),
      python(`changes = (spark.read\n  .option("readChangeFeed", "true")\n  .option("startingVersion", ${cdf.from})\n  .table("orders"))`, 'PySpark: zmiany od wersji 2 jako DataFrame'),
      list(
        `<code>readChangeFeed</code> mówi, że chcemy zmian, a nie zawartości tabeli.`,
        `<code>startingVersion</code> to wersja, od której czytamy.`
      ),
      p(`Ten sam odczyt można uruchomić jako stream, czyli zapytanie, które działa stale albo cyklicznie i przetwarza tylko to, co przybyło. Swój postęp zapisuje w osobnym katalogu, który też nazywa się checkpoint. To inna rzecz niż checkpoint logu z części ${part('checkpoint-deletion-vectors')}: tamten skraca czytanie logu, ten pamięta, dokąd doszedł odbiorca.`
      ),
      known(
        'W Snowflake',
        `Podobną rolę pełni Stream na tabeli: też podaje zmienione wiersze zamiast całej tabeli.`,
        `Różnica jest w tym, kto pamięta postęp. Stream sam przesuwa swój offset, gdy użyjesz go w transakcji DML. Przy CDF pamięta odbiorca: checkpoint streamingu albo własna tabela kontrolna z numerem wersji.`
      ),
      warn('CDF to nie CDC ze źródła', `CDC (change data capture) przenosi zmiany z bazy operacyjnej do lakehouse. CDF opisuje zmiany w samej tabeli Delta, już po załadowaniu.`),
      h3('Jak odbiorca stosuje zmiany'),
      p(`Skoro postęp pamięta odbiorca, warto zobaczyć, jak wygląda jego praca krok po kroku.`),
      steps(
        `<b>Wybierz wiersze.</b> Do odtworzenia stanu wystarczą <code>insert</code>, <code>update_postimage</code> i <code>delete</code>. Wiersz <code>update_preimage</code> tutaj pomijasz. Przydaje się w innym zadaniu, przy korekcie agregatów: odejmujesz starą wartość i dodajesz nową.`,
        `<b>Zostaw jedną zmianę na klucz.</b> Jeśli w zakresie ten sam klucz zmienił się kilka razy, liczy się zmiana z najwyższym <code>_commit_version</code>. Gdyby to samo zamówienie zostało zmienione w commicie ${cdf.from} i usunięte w commicie ${cdf.to}, w celu ma zostać usunięte, a nie zaktualizowane.`,
        `<b>Zastosuj.</b> <code>insert</code> i <code>update_postimage</code> wstawiają albo nadpisują wiersz o tym kluczu, <code>delete</code> go usuwa. To MERGE po kluczu z części ${part('merge')}.`,
        `<b>Dopiero teraz zapisz postęp.</b> Zakres jest obustronnie domknięty: po przetworzeniu wersji od ${cdf.from} do ${cdf.to} następny odczyt zaczyna się od wersji ${cdf.to + 1}. Start od ${cdf.to} zastosowałby commit ${cdf.to} drugi raz.`
      ),
      p(`Kolejność dwóch ostatnich kroków ma znaczenie. Jeśli job padnie po zapisie do celu, a przed zapisaniem numeru, następne uruchomienie przetworzy ten sam zakres jeszcze raz. Dlatego zapis do celu musi znosić powtórkę, czyli być idempotentny. Odwrotna kolejność jest gorsza: numer zapisany przed udanym zapisem gubi zmiany.`),
      p(`Te cztery kroki to rozumowanie projektowe. Dokumentacja CDF podaje typy zmian i domknięty zakres, a po gotowy mechanizm stosowania zmian odsyła do AUTO CDC w pipeline'ach, które zobaczysz w następnej części.`),
      h3('Włączanie i ograniczenia'),
      sql(`ALTER TABLE orders SET TBLPROPERTIES\n  (delta.enableChangeDataFeed = true);`),
      list(
        `<b>Trzeba go włączyć.</b> Klasycznie służy do tego właściwość tabeli z przykładu wyżej.`,
        `<b>Działa od momentu włączenia.</b> Rejestruje zmiany dopiero od tej chwili, więc historii wstecz nie ma.`,
        `<b>Nie jest archiwum.</b> Pliki zmian podlegają retencji tabeli, więc VACUUM je usuwa. Dokumentacja mówi wprost, że CDF nie jest trwałym zapisem wszystkich zmian. Odbiorca, który nie czytał zmian dłużej niż retencja, ma dwa wyjścia: przeładować całość albo sięgnąć do własnego archiwum zmian, jeśli wcześniej zapisywał je przyrostowo do osobnej tabeli.`
      ),
      deeper(
        'Automatic change data feed',
        `Dokumentacja Databricks zaleca dziś migrację do <b>automatic change data feed</b>, liczonego przy odczycie i bez ustawień na tabeli. Wymaga nowego Databricks Runtime oraz między innymi tabeli z włączoną funkcją row tracking. Starszego i nowego CDF nie da się używać razem na jednej tabeli. Numer wersji jest w tabeli w części ${part('wybor-platformy')}.`
      )
    ]
  },
  {
    id: 'lakeflow',
    title: 'Lakeflow: jobs, medallion i deklaratywne pipeline\'y',
    blocks: [
      p(`Notebook, który działa, gdy go klikniesz, to jeszcze nie pipeline. Ktoś musi go uruchomić o 2:00, poczekać na dane, ponowić po błędzie i powiadomić zespół. Databricks zbiera te funkcje pod nazwą <b>Lakeflow</b>: Lakeflow Connect pobiera dane ze źródeł, Lakeflow pipelines je przekształcają, a Lakeflow Jobs wszystko uruchamia.`),
      h3('Lakeflow Jobs: kiedy i w jakiej kolejności'),
      p(`Lakeflow Jobs to harmonogram i orkiestrator. <b>Job</b> składa się z <b>tasków</b>, czyli kroków. Zależności między nimi tworzą graf: ten krok dopiero po tamtym.`),
      p(`Uwaga na słowo. Task w Lakeflow Jobs to krok joba, na przykład notebook albo zapytanie. Task Sparka, który mignął w poprzednich częściach, to jednostka pracy wewnątrz jednego obliczenia.`),
      list(
        `<b>Co może być taskiem:</b> notebook, skrypt Pythona, zapytanie SQL, pipeline, projekt dbt albo inny job.`,
        `<b>Co uruchamia job:</b> harmonogram albo zdarzenie, na przykład pojawienie się nowych plików w magazynie.`,
        `<b>Co się dzieje po błędzie:</b> task może mieć ustawione ponawianie, a kolejne taski mogą zależeć od wyniku poprzednich, na przykład „uruchom tylko wtedy, gdy wszystkie się udały”. Job wysyła powiadomienie e-mailem albo webhookiem.`
      ),
      known(
        'W Snowflake',
        `To odpowiednik Tasks i grafu zadań: harmonogram albo wyzwalanie zdarzeniem i zależności między zadaniami.`,
        `Analogia kończy się na tym, co jest krokiem. Taskiem w Lakeflow Jobs bywa nie tylko SQL: także notebook, skrypt Pythona, cały pipeline albo projekt dbt, a każdy task może dostać inny compute. Jeśli dziś dbt uruchamia Ci zewnętrzny orkiestrator, tutaj może to robić job.`
      ),
      h3('Medallion: trzy warstwy tabel'),
      p(`Wróćmy do pipeline'u z części ${part('platforma')}: <code>orders_bronze</code>, <code>orders</code>, <code>revenue_daily</code>. Taki układ, od danych surowych do gotowych dla raportu, ma nazwę: <b>medallion architecture</b>.`),
      table(
        ['Warstwa', 'Co zawiera', 'W naszym przykładzie', 'Mechanizmy z tego rozdziału'],
        [
          ['<b>Bronze</b>', 'Dane surowe, niesprawdzone, w stanie ze źródła. Dopisywane przyrostowo', '<code>orders_bronze</code>', `Dopisywanie i schema evolution (${ref('schemat')})`],
          ['<b>Silver</b>', 'Dane sprawdzone, oczyszczone i wzbogacone', '<code>orders</code>', `Reguły jakości, MERGE po kluczu, schema enforcement (${ref('merge', 'schemat')})`],
          ['<b>Gold</b>', 'Mocno przetworzone widoki danych dla analityki', '<code>revenue_daily</code>', `Agregaty czytane przez SQL warehouse (${ref('compute')})`]
        ],
        'Opis warstw według dokumentacji Databricks. Kolumna z mechanizmami to typowe zastosowanie, a nie reguła.'
      ),
      p(`Po co trzymać dane surowe? Gdy w logice czyszczenia znajdzie się błąd, tabelę silver da się przeliczyć od nowa z bronze, bez proszenia systemu źródłowego o dane jeszcze raz. Działa to tak daleko wstecz, jak daleko sięgają dane w bronze.`),
      p(`Dokumentacja Databricks nazywa ten układ zalecaną praktyką, a nie wymogiem. Liczba warstw nie jest święta. Ważna jest zasada: surowe osobno, sprawdzone osobno, gotowe dla odbiorców osobno.`),
      known(
        'W dbt',
        `Przypomina to podział na staging, intermediate i marts: od danych bliskich źródłu do tabel dla odbiorców.`,
        `To pomocna analogia, ale nie mapowanie jeden do jednego. Bronze to fizyczna kopia surowych danych, bliższa temu, co w projekcie dbt jest źródłem, niż modelom staging. Modele staging, które porządkują nazwy i typy, leżą już bliżej silver.`
      ),
      h3('Lakeflow pipelines: jakie tabele mają istnieć'),
      p(`Te trzy warstwy można zbudować jobem z notebookami: krok po kroku piszesz, co wczytać, co z czym złączyć i gdzie zapisać. <b>Lakeflow pipelines</b> idą krok dalej. Nie piszesz kroków. Deklarujesz, jakie tabele mają powstać i z jakiego zapytania, a platforma sama ustala kolejność i przetwarza tylko nowe dane.`),
      p(`Zobaczmy cały pipeline sklepu, tabela po tabeli. Jedno uzupełnienie: w plikach ze sklepu każde zamówienie ma też datę <code>order_date</code> i czas ostatniej zmiany <code>updated_at</code>. W małej tabeli z części ${part('log-transakcyjny')} pominęliśmy je dla czytelności.`),
      p(`Najpierw bronze: wczytanie plików.`),
      sql(`CREATE OR REFRESH STREAMING TABLE\n  orders_bronze\nAS SELECT * FROM STREAM read_files(\n  "${landing}",\n  format => "json");`, 'Bronze: pliki z wolumenu'),
      list(
        `<b>Streaming table</b> to tabela przyrostowa. Przetwarza każdy rekord źródła raz, przy założeniu, że źródło tylko rośnie. Nie piszesz logiki „co już wczytałem”: pilnuje tego pipeline.`,
        `<code>read_files</code> ze słowem <code>STREAM</code> uruchamia <b>Auto Loader</b>: mechanizm Databricks, który przyrostowo wczytuje nowe pliki pojawiające się w magazynie. Plik raz wczytany nie zostanie wczytany ponownie.`,
        `Ścieżka wskazuje wolumen z części ${part('unity-catalog')}, do którego sklep zapisuje eksporty.`
      ),
      p(`Potem pierwsza połowa silver: kontrola jakości. Tabela <code>orders_valid</code> jest pośrednia, na mapie z części ${part('platforma')} jej nie było.`),
      sql(`CREATE OR REFRESH STREAMING TABLE\n  orders_valid (\n  CONSTRAINT valid_amount\n    EXPECT (amount > 0)\n    ON VIOLATION DROP ROW\n) AS SELECT * FROM STREAM orders_bronze;`, 'Silver, krok 1: reguła jakości'),
      p(`<b>Expectation</b> to reguła jakości zapisana w definicji tabeli. Tutaj wiersz, w którym kwota nie jest większa od zera, zostaje odrzucony, zanim trafi do tabeli. Możliwe są trzy reakcje na naruszenie.`),
      table(
        ['Zapis reguły', 'Wiersz, który ją łamie'],
        [
          ['<code>EXPECT (…)</code>', 'Zostaje zapisany, a naruszenie jest liczone'],
          ['<code>… ON VIOLATION DROP ROW</code>', 'Zostaje odrzucony'],
          ['<code>… ON VIOLATION FAIL UPDATE</code>', 'Zatrzymuje całą aktualizację']
        ],
        'Trzy reakcje expectation na naruszenie, według dokumentacji Databricks.'
      ),
      p(`Druga połowa silver jest najciekawsza. Sklep wysyła nie tylko nowe zamówienia, ale też zmiany starych. Tabela <code>orders</code> ma mieć jeden, aktualny wiersz na zamówienie.`),
      sql(`CREATE OR REFRESH STREAMING TABLE orders;\n\nCREATE FLOW orders_upsert AS AUTO CDC INTO\n  orders\nFROM stream(orders_valid)\nKEYS (id)\nSEQUENCE BY updated_at\nSTORED AS SCD TYPE 1;`, 'Silver, krok 2: jeden aktualny wiersz na zamówienie'),
      list(
        `<code>CREATE FLOW</code> definiuje flow, czyli przepływ: element pipeline'u, który zasila tabelę danymi ze źródła. W poprzednich tabelach przepływ był ukryty w <code>AS SELECT</code>.`,
        `<code>KEYS (id)</code> to klucz, po którym rekordy trafiają w wiersze celu. To samo co warunek <code>ON</code> w MERGE.`,
        `<code>SEQUENCE BY updated_at</code> ustala kolejność zmian. Starsza zmiana, która dotrze po nowszej, nie nadpisze jej. To samo co warunek <code>s.updated_at &gt; t.updated_at</code>.`,
        `<code>SCD TYPE 1</code> znaczy: trzymaj tylko najnowszą wersję każdego rekordu.`
      ),
      p(`To jest dokładnie ta praca, którą w części ${part('merge')} trzeba było zaprojektować ręcznie: klucz, kolejność i jedna wersja na klucz. <b>AUTO CDC</b> robi ją za Ciebie. Dlatego warto najpierw rozumieć MERGE, a dopiero potem oddać go platformie.`),
      p(`Na końcu gold: przychód na dzień.`),
      sql(`CREATE OR REFRESH MATERIALIZED VIEW\n  revenue_daily\nAS SELECT order_date,\n  SUM(amount) AS revenue\nFROM orders\nGROUP BY order_date;`, 'Gold: agregat dla dashboardu'),
      p(`<b>Materialized view</b> przechowuje wynik zapytania. Platforma przelicza go w miarę potrzeby, tak żeby odpowiadał bieżącym danym. Od zwykłego widoku różni się tym, że wynik jest zapisany, więc dashboard nie liczy agregacji przy każdym otwarciu.`),
      p(`Zwróć uwagę, czego w tym kodzie nie ma. Nie ma kolejności kroków: pipeline sam wykrywa, że <code>orders_valid</code> zależy od <code>orders_bronze</code>, a <code>revenue_daily</code> od <code>orders</code>. Nie ma obsługi checkpointów ani ponawiania. Nie ma też ani jednej linii o compute.`),
      known(
        'W dbt i Snowflake',
        `W dbt deklarujesz modele jako zapytania <code>SELECT</code>, dbt wyprowadza z nich graf zależności, a testy sprawdzają dane. Pipeline deklaratywny robi to samo po stronie Databricks: tabela to zapytanie, graf wynika z odwołań, a expectations pełnią rolę testów. W Snowflake najbliżej są dynamic tables: też podajesz zapytanie, a usługa pilnuje zależności i odświeżania.`,
        `Analogia z dynamic tables kończy się na zakresie: pipeline obejmuje też wczytywanie plików, reguły jakości i AUTO CDC. Analogia z dbt kończy się na wykonaniu. dbt generuje SQL i wysyła go do silnika, a orkiestrację i przyrostowość ustawiasz sam. Pipeline sam wykonuje kod: zarządza compute, stanem streamingu i ponawianiem. Expectation działa w trakcie zapisu i potrafi odrzucić wiersz, a test dbt sprawdza tabelę po fakcie. Jedno nie wyklucza drugiego: dbt jest też typem taska w Lakeflow Jobs.`
      ),
      h3('Jobs i pipelines razem'),
      p(`Podział ról jest prosty. Jobs odpowiada na pytanie „kiedy i w jakiej kolejności”. Pipelines odpowiadają na pytanie „jakie tabele mają istnieć i z czego powstają”. W praktyce łączy się oba: pipeline jest jednym z tasków joba, który uruchamia go o 2:00 i powiadamia, gdy coś pójdzie źle.`),
      p(`Cena: to osobny model pracy, a nie zwykły job z notebookiem. Nie każdą logikę da się wygodnie wyrazić deklaratywnie.`),
      h3('Notebooki i praca z kodem'),
      list(
        `<b>Notebook</b> to dokument z komórkami kodu w Pythonie, SQL, Scali i R. Dobry do eksploracji i jako task joba.`,
        `<b>Git folders</b> (dawniej Repos) podpinają repozytorium Git do workspace: gałęzie, commity i pull requesty zamiast kopiowania notebooków.`,
        `<b>Databricks Connect</b> to biblioteka kliencka, która łączy Twoje IDE z compute Databricks. Piszesz i debugujesz lokalnie, a kod wykonuje się na platformie.`,
        `Dojrzały sposób pracy: logika siedzi w zwykłych funkcjach i modułach Pythona, które testujesz lokalnie. Notebook albo task tylko je wywołuje. To rada praktyczna, a nie reguła z dokumentacji.`
      ),
      deeper(
        'Nowa kolumna w plikach źródłowych',
        `Auto Loader domyślnie sam wykrywa schemat plików. Gdy pojawi się w nich nowa kolumna, strumień zatrzymuje się z błędem, a nowa kolumna trafia do schematu. Po ponownym uruchomieniu przetwarzanie idzie dalej z nowym schematem. Dlatego dokumentacja radzi uruchamiać taki strumień w Lakeflow Jobs, które uruchomią go ponownie.`
      ),
      deeper(
        'Nazwy: DLT, Lakeflow pipelines, Spark Declarative Pipelines',
        `Ten produkt nazywał się Delta Live Tables (DLT). Dokumentacja Databricks z listopada 2026 mówi, że to teraz Lakeflow pipelines, a jej strona główna nosi tytuł „Spark Declarative Pipelines on Lakeflow”. W ogłoszeniach spotkasz też „Lakeflow Declarative Pipelines”. To ten sam produkt na różnych etapach nazewnictwa.`,
        `Lakeflow pipelines są zbudowane na otwartym Apache Spark Declarative Pipelines i z nim zgodne, ale dokładają własne funkcje. AUTO CDC jest jedną z nich: w otwartej wersji nie jest dostępne. Zastąpiło wcześniejsze APPLY CHANGES i obsługuje także SCD typu 2.`
      )
    ]
  },
  {
    id: 'bundles-cicd',
    title: 'Bundles, CI/CD, monitoring i cały pipeline',
    blocks: [
      p(`Pipeline działa. Zostaje pytanie, jak trafił na produkcję. Job wyklikany w interfejsie istnieje w jednym workspace. Nikt go nie zrecenzował i nie da się go odtworzyć po pomyłce.`),
      p(`W dbt ten problem jest rozwiązany od początku: projekt leży w Gicie, a <code>dbt run --target prod</code> wdraża te same pliki na inne środowisko. Databricks ma do tego <b>Declarative Automation Bundles</b> (dawniej Databricks Asset Bundles, w skrócie DABs). Bundle zamienia definicje jobów i pipeline'ów w pliki w repozytorium.`),
      yaml(
        `bundle:\n  name: orders_etl\nresources:\n  jobs:\n    nightly_orders:\n      tasks:\n        - task_key: load\n          notebook_task:\n            notebook_path: ./src/load.py\ntargets:\n  dev:\n    mode: development\n    default: true\n  prod:\n    mode: production\n    run_as:\n      service_principal_name: …`,
        'databricks.yml'
      ),
      list(
        `<code>bundle</code>: bundle to katalog w repozytorium z tym plikiem i kodem obok. Nazwa identyfikuje wdrożenie.`,
        `<code>resources</code>: co ma powstać w workspace. To ta sama definicja joba, którą widać w interfejsie, tylko zapisana jako kod i recenzowana w pull requeście. Ścieżki wskazują pliki z repozytorium, więc wdrożenie przenosi kod i definicję razem.`,
        `<code>targets</code>: środowiska, tak jak targety w dbt. W trybie <code>development</code> zasoby dostają prefiks z nazwą użytkownika, a harmonogramy są wstrzymane, więc dwie osoby nie wchodzą sobie w drogę.`,
        `<code>run_as</code>: tożsamość, na której działa job. Na produkcji jest nią <b>service principal</b>, czyli tożsamość techniczna, a nie konto osoby. Dokumentacja zaleca service principale także do samego wdrażania na produkcję.`
      ),
      p(`Dla czytelności przykład pokazuje job z jednym notebookiem. Pipeline z części ${part('lakeflow')} deklaruje się w tym samym pliku, w sekcji <code>resources</code>.`),
      h3('Typowy przepływ zmiany'),
      steps(
        `<b>Pull request:</b> testy jednostkowe i <code>databricks bundle validate</code>.`,
        `<b>Dev albo staging:</b> <code>databricks bundle deploy -t dev</code> i próbny przebieg przez <code>bundle run</code>.`,
        `<b>Merge do main:</b> pipeline CI wdraża <code>-t prod</code> jako service principal.`,
        `<b>Produkcja:</b> job działa według harmonogramu, a następna zmiana wraca tą samą drogą.`
      ),
      known(
        'W dbt',
        `Bundle jest dla zasobów platformy tym, czym projekt dbt dla modeli: definicja w Gicie, te same pliki dla każdego środowiska, wdrożenie jednym poleceniem z CI.`,
        `Analogia kończy się na tym, co jest wdrażane. dbt wdraża modele SQL do hurtowni. Bundle wdraża zasoby platformy, które dopiero będą coś uruchamiać: joby, pipeline'y i ich konfigurację.`
      ),
      list(
        `<b>Bundles a Terraform.</b> Praktyczny podział: Terraform do infrastruktury (workspace'y, sieć, magazyny, konfiguracja Unity Catalog), bundles do zasobów projektu (joby, pipeline'y). To ocena praktyczna, a nie reguła z dokumentacji.`,
        `<b>Logowanie z CI.</b> Pipeline CI musi się zalogować do Databricks. Dokumentacja zaleca workload identity federation: pipeline dostaje krótkotrwałą tożsamość i nie przechowuje sekretów Databricks.`,
        `<b>Status.</b> Dokumentacja Databricks nazywa bundles zalecanym podejściem do CI/CD. Zmiana nazwy na Declarative Automation Bundles (marzec 2026) nie zmieniła polecenia CLI ani formatu konfiguracji.`
      ),
      h3('Monitoring: gdzie patrzeć, gdy coś nie działa'),
      table(
        ['Pytanie', 'Gdzie szukać'],
        [
          ['Czy job się udał i ile trwał?', 'Historia przebiegów w Lakeflow Jobs, powiadomienia, tabela <code>system.lakeflow.job_run_timeline</code>'],
          ['Dlaczego zapytanie jest wolne?', 'Historia zapytań i query profile: plan z metrykami operatorów. To odpowiednik Query Profile ze Snowflake'],
          ['Ile wierszy odrzuciły reguły jakości?', 'Dziennik zdarzeń pipeline\'u, w tym wyniki expectations'],
          ['Ile to kosztuje?', 'Tabela <code>system.billing.usage</code>'],
          ['Czy dane wyglądają inaczej niż zwykle?', 'Funkcja data quality monitoring: wykrywanie anomalii i profilowanie danych']
        ],
        'Tabele systemowe to zwykłe tabele w katalogu system. Pytasz o nie SQL-em tak samo jak o dane biznesowe.'
      ),
      h3('Wszystko razem: jedna noc pipeline\'u sklepu'),
      p(`Na koniec przejdźmy raz przez cały pipeline i sprawdźmy, które mechanizmy z tego rozdziału pracują w każdym kroku.`),
      figure(`Ilustracja. Pipeline sklepu po złożeniu wszystkich elementów. Wyróżnione są tabele warstwy silver. Nazwy wymyślone.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Noc: Lakeflow Job uruchamia pipeline',
            steps: [
              { name: 'Wolumen landing', where: 'nowy plik JSON ze sklepu', hot: false },
              { name: 'orders_bronze', where: 'Auto Loader: tylko nowe pliki', hot: false },
              { name: 'orders_valid', where: 'expectation odrzuca złe wiersze', hot: true },
              { name: 'orders', where: 'AUTO CDC: jeden wiersz na zamówienie', hot: true },
              { name: 'revenue_daily', where: 'materialized view', hot: false },
              { name: 'Dashboard', where: 'rano, przez SQL warehouse', hot: false }
            ]
          }
        ]
      }),
      table(
        ['Co się dzieje', 'Mechanizm', 'Gdzie w rozdziale'],
        [
          ['Sklep zapisuje plik z zamówieniami', 'Object storage i wolumen Unity Catalog', ref('platforma', 'unity-catalog')],
          ['O 2:00 rusza job, a po błędzie ponawia task i powiadamia zespół', 'Lakeflow Jobs', ref('lakeflow')],
          ['Do bronze trafiają tylko nowe pliki', 'Streaming table i Auto Loader', ref('lakeflow')],
          ['Wiersz z kwotą 0 nie przechodzi dalej', 'Expectation', ref('lakeflow')],
          ['Zmiana statusu zamówienia aktualizuje istniejący wiersz', 'AUTO CDC, czyli MERGE po kluczu z kolejnością', ref('merge', 'lakeflow')],
          ['Aktualizacja wchodzi w całości albo wcale', 'Commit w logu transakcyjnym', ref('log-transakcyjny')],
          ['Analityk, który czyta w trakcie, widzi poprzednią wersję', 'Snapshot isolation', ref('rownolegle-zapisy')],
          ['Małe pliki z nocnych zapisów są sklejane, stare usuwane', 'OPTIMIZE i VACUUM, na tabelach managed predictive optimization', ref('time-travel-vacuum', 'male-pliki-optimize')],
          ['Zapytanie o jednego klienta otwiera mało plików', 'Data skipping i liquid clustering', ref('data-skipping-clustering')],
          ['Dashboard czyta przychód dzienny', 'SQL warehouse', ref('compute')],
          ['Analityk widzi gold, a nie widzi surowych plików', 'Uprawnienia Unity Catalog', ref('unity-catalog')],
          ['Zły plik ze sklepu zepsuł dane', 'DESCRIBE HISTORY i RESTORE w oknie retencji', ref('time-travel-vacuum')],
          ['Inny zespół potrzebuje tylko zmian z orders', 'Change Data Feed', ref('change-data-feed')],
          ['Poprawka kodu trafia na produkcję', 'Bundle, pull request i service principal', ref('bundles-cicd')]
        ],
        'Przykład projektowy: pokazuje, jak mechanizmy łączą się w całość. To nie opis działającego wdrożenia.'
      ),
      p(`Jeśli każdy wiersz tej tabeli potrafisz rozwinąć w dwa zdania (jaki problem, jaki mechanizm), masz obraz platformy, którego potrzeba w rozmowie o architekturze.`)
    ]
  }
];
