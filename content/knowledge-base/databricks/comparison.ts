import { deeper, figure, h3, list, p, steps, table } from '../blocks';
import type { KbSection } from '../types';
import { part, type PartId } from './example';

/** Części 17–18: ekosystem Azure, porównanie platform, decyzje architektoniczne i szczegóły zależne od wersji. */

/** Minimalne wersje Databricks Runtime z dokumentacji. Jedno miejsce w rozdziale, w którym stoją numery. */
export const versions: { feature: string; since: string; where: PartId }[] = [
  { feature: 'Deletion vectors: zapis ze wszystkimi optymalizacjami', since: '14.3 LTS (odczyt od 12.2 LTS)', where: 'checkpoint-deletion-vectors' },
  { feature: 'Row-level concurrency', since: '14.3 LTS', where: 'rownolegle-zapisy' },
  { feature: 'MERGE: klauzula WHEN NOT MATCHED BY SOURCE', since: '12.2 LTS oraz Databricks SQL', where: 'merge' },
  { feature: 'MERGE: warunki WHEN MATCHED przy wykrywaniu wielu dopasowań', since: '16.0', where: 'merge' },
  { feature: 'MERGE WITH SCHEMA EVOLUTION', since: '15.2 albo 15.4 LTS (dokumentacja podaje obie)', where: 'schemat' },
  { feature: 'INSERT … WITH SCHEMA EVOLUTION', since: '18.1', where: 'schemat' },
  { feature: 'Type widening', since: '15.4 LTS', where: 'schemat' },
  { feature: 'Blokada time travel poza retencją plików', since: '18.0 (tabele managed w Unity Catalog: 12.2 LTS)', where: 'time-travel-vacuum' },
  { feature: 'Retencja logu nie może być krótsza niż retencja plików', since: '18.0', where: 'time-travel-vacuum' },
  { feature: 'VACUUM LITE', since: '16.1 albo 16.4 LTS (dokumentacja podaje obie)', where: 'time-travel-vacuum' },
  { feature: 'Liquid clustering dla tabel Delta, ogólna dostępność', since: '15.4 LTS', where: 'data-skipping-clustering' },
  { feature: 'OPTIMIZE FULL', since: '16.0', where: 'data-skipping-clustering' },
  { feature: 'CLUSTER BY AUTO', since: '15.4 LTS', where: 'data-skipping-clustering' },
  { feature: 'Automatic change data feed', since: '19', where: 'change-data-feed' },
  { feature: 'Odczyt tabel Delta przez klientów Iceberg (UniForm)', since: '14.3 LTS', where: 'wybor-platformy' }
];

const chain = [
  { name: 'Źródła', where: 'systemy, w których powstają dane' },
  { name: 'Data Factory', where: 'przenosi dane i zleca pracę' },
  { name: 'ADLS / OneLake', where: 'magazyn plików' },
  { name: 'Databricks albo Fabric', where: 'przetwarzanie' },
  { name: 'Semantic model', where: 'tabele, relacje i miary' },
  { name: 'Raport Power BI', where: 'to, co widzi odbiorca' }
];

export const comparison: KbSection[] = [
  {
    id: 'microsoft',
    title: 'Ekosystem Azure i Microsoft Fabric: siedem nazw',
    blocks: [
      p(`Wiele projektów na Databricks działa w Azure, a obok coraz częściej stoi Microsoft Fabric. W ogłoszeniach i na spotkaniach projektowych pada wtedy kilka nazw naraz: ADLS, Data Factory, OneLake, Direct Lake. Nie trzeba umieć ich obsługiwać. Trzeba wiedzieć, która usługa co robi i w którym miejscu drogi danych stoi.`),
      figure(`Ilustracja. Typowa droga danych w projekcie na Azure. Orientacja architektoniczna według Microsoft Learn (stan na listopad 2026), nie instrukcja obsługi.`, {
        kind: 'lanes',
        lanes: [{ label: 'Od źródła do raportu', steps: chain.map((s, i) => ({ ...s, hot: i === 2 })) }]
      }),
      p(`Wyróżniony krok to miejsce, w którym leżą tabele Delta. Wszystko, czego dotyczyły części ${part('katalog-plikow')}–${part('data-skipping-clustering')}, dzieje się właśnie tam. Reszta to usługi wokół. Idziemy po kolei.`),
      p(`<b>ADLS Gen2</b> (Azure Data Lake Storage) to magazyn plików, czyli to samo miejsce na mapie co S3 w AWS. Tu leżą pliki tabel Delta. Według dokumentacji nie jest osobną usługą, tylko zestawem możliwości zbudowanych na Azure Blob Storage z myślą o analityce. Najważniejsza z nich to prawdziwe katalogi: zmiana nazwy albo usunięcie katalogu to jedna atomowa operacja na metadanych. To tylko storage. Nie ma silnika zapytań ani transakcji na poziomie tabeli. Te dokłada Delta Lake i silnik, który ją czyta.`),
      p(`<b>Azure Data Factory</b> (ADF) to orkiestrator i narzędzie do kopiowania danych. Przenosi dane ze źródeł do magazynu i zleca przetwarzanie innym usługom. Jej pipeline składa się z aktywności: skopiuj dane ze źródła, a potem uruchom przetwarzanie gdzie indziej. Ma aktywności dla Azure Databricks, które uruchamiają notebook albo job. ADF zwykle nie liczy sam. Stąd spór spotykany w projektach: ADF czy Lakeflow Jobs jako orkiestrator. Microsoft opisuje Data Factory w Fabric jako następną generację ADF.`),
      p(`<b>Azure Databricks</b> to ta sama platforma, którą opisuje ten rozdział, dostępna jako usługa w Azure. Nazwy produktów są identyczne. Różnice dotyczą integracji z Azure: tożsamości, sieci, rozliczeń. W wariancie klasycznym compute działa w Twojej subskrypcji Azure i tam też leży magazyn workspace'u.`),
      p(`<b>Microsoft Fabric</b> to sąsiad i konkurent Databricks: jedna platforma analityczna w modelu SaaS, która obsługuje całą drogę danych, od pobrania po raport. Ma kilka modułów: Data Factory, Data Engineering ze Sparkiem, Data Warehouse, Real-Time Intelligence, Data Science i Power BI. Wszystkie pracują na wspólnym magazynie i dzielą wspólną pojemność obliczeniową (capacity), zamiast rozliczać każdy silnik osobno. Jest mniej do konfigurowania niż w Databricks, ale i mniej kontroli nad compute.`),
      p(`<b>OneLake</b> to dla Fabric to samo, czym dla Databricks jest object storage z plikami tabel: jedno miejsce na dane całej organizacji. Jest zbudowany na ADLS Gen2. Każdy tenant Fabric, czyli organizacja w chmurze Microsoft, ma dokładnie jeden, tworzony automatycznie. Tabele są w formacie Delta (Microsoft pisze „Delta Parquet”) albo Iceberg. Tu obie platformy się stykają: skróty (shortcuts) to odwołania do danych, które leżą gdzie indziej, na przykład w ADLS albo S3, bez kopiowania.`),
      p(`<b>Fabric Lakehouse i Warehouse</b> to dwa sposoby pracy na danych w OneLake, dla dwóch rodzajów zespołów. Oba przechowują dane w formacie Delta. W Lakehouse piszesz Sparkiem i trzymasz dane strukturalne i niestrukturalne, a zapytania SQL są tylko do odczytu. Warehouse daje pełny T-SQL, czyli dialekt SQL znany z SQL Servera, z zapisem i transakcjami ACID na wielu tabelach. Inżynierowie pracujący w Sparku biorą Lakehouse, zespół SQL bierze Warehouse.`),
      p(`<b>Power BI semantic model</b> to warstwa między tabelami a raportem: tabele, relacje i miary, na których stoją raporty. To ten sam pomysł co warstwa semantyczna w innych narzędziach BI. Nie jest tabelą, tylko modelem zbudowanym nad tabelami. Dlatego w Databricks ani w Snowflake nie ma go wśród tabel.`),
      deeper(
        'Nazwy, które padają przy tych usługach',
        `<b>Tryby semantic modelu.</b> Import trzyma kopię danych w pamięci. DirectQuery wysyła zapytania do źródła na żywo. Direct Lake ładuje dane do pamięci prosto z tabel Delta w OneLake i wymaga pojemności Fabric.`,
        `<b>Mirrored catalog.</b> Dane z Unity Catalog można udostępnić w Fabric bez przenoszenia: katalog jest widoczny w Fabric przez skróty.`,
        `<b>Pojemność Fabric</b> mierzy się w jednostkach F. <b>SQL analytics endpoint</b> to nazwa odczytu SQL w Fabric Lakehouse. W portalu Azure klasyczny workspace Databricks nazywa się workspace hybrydowym.`
      ),
      p(`W skrócie: ADLS to magazyn. Data Factory przenosi dane i zleca pracę. Databricks i Fabric przetwarzają. Semantic model podaje dane raportom. Obie platformy łączy tabela Delta w object storage, dlatego częściej się uzupełniają, niż wykluczają.`)
    ]
  },
  {
    id: 'wybor-platformy',
    title: 'Snowflake, Databricks, Fabric: porównanie i decyzje',
    blocks: [
      p(`Wszystkie trzy platformy rozdzielają storage od compute. Wszystkie obsługują dziś otwarte formaty tabel, każda w innym zakresie. Różnią się tym, od czego zaczynały, i tym, ile pracy oddajesz usłudze.`),
      list(
        `<b>Snowflake</b> zaczyna od hurtowni: widzisz SQL, a dane domyślnie leżą w magazynie usługi.`,
        `<b>Databricks</b> zaczyna od plików w otwartym formacie i silnika ogólnego przeznaczenia.`,
        `<b>Fabric</b> zaczyna od Power BI i jednego magazynu OneLake.`
      ),
      h3('Ściąga: to, co znasz, i jego odpowiednik'),
      p(`Najpierw podsumowanie analogii, które pojawiały się w całym rozdziale. Każda jest dobrym punktem wejścia i każda gdzieś się kończy.`),
      table(
        ['Snowflake i dbt', 'Databricks i Delta Lake', 'Gdzie analogia się kończy', 'Część'],
        [
          ['Mikropartycje', 'Pliki danych Parquet', 'Pliki są widoczne i Twoje. Ich liczbą i rozmiarem ktoś musi zarządzać', `${part('platforma')}, ${part('male-pliki-optimize')}`],
          ['Pruning', 'Data skipping', 'Działa tylko na danych ułożonych. Samo się nie ułoży', String(part('data-skipping-clustering'))],
          ['Automatic Clustering', 'Liquid clustering i OPTIMIZE', 'Układanie uruchamia Twój job albo predictive optimization', String(part('data-skipping-clustering'))],
          ['Time Travel i Fail-safe', 'Delta time travel', 'Dwie retencje, VACUUM do uruchomienia, brak Fail-safe', String(part('time-travel-vacuum'))],
          ['Streams', 'Change Data Feed', 'Postęp pamięta odbiorca, a nie obiekt w bazie', String(part('change-data-feed'))],
          ['Tasks', 'Lakeflow Jobs', 'Taskiem bywa notebook, skrypt, pipeline albo projekt dbt', String(part('lakeflow'))],
          ['Virtual warehouses', 'Compute i SQL warehouses', 'Kilka rodzajów compute. SQL warehouse wykonuje tylko SQL', String(part('compute'))],
          ['Baza, schemat, tabela', 'Katalog, schemat, tabela', 'Katalog obejmuje też wolumeny z plikami i modele', String(part('unity-catalog'))],
          ['Role i granty', 'Uprawnienia Unity Catalog', 'Dostaje je użytkownik, grupa albo service principal. Magazyn trzeba chronić osobno', String(part('unity-catalog'))],
          ['Modele incremental w dbt', 'MERGE i AUTO CDC', 'Klucz, kolejność i deduplikacja to Twoje decyzje', `${part('merge')}, ${part('lakeflow')}`],
          ['Projekt dbt', 'Deklaratywne pipeline\'y i bundles', 'Pipeline sam wykonuje kod. Bundle wdraża zasoby platformy', `${part('lakeflow')}, ${part('bundles-cicd')}`]
        ],
        'Analogie jako punkt wejścia. Mechanizmy nie są identyczne.'
      ),
      h3('Dane i format'),
      list(
        `<b>Snowflake.</b> Domyślnie magazyn zarządzany przez Snowflake, dane w mikropartycjach, których nie widzisz. Alternatywa: tabele Apache Iceberg w Twoim magazynie.`,
        `<b>Databricks.</b> Pliki w object storage w otwartym formacie: Delta Lake jako domyślny, Iceberg jako opcja. Inne silniki mogą je czytać, jeśli obsługują funkcje użyte w tabeli i mają do niej dostęp.`,
        `<b>Fabric.</b> OneLake: jeden magazyn na tenant, tabele w Delta Parquet albo Iceberg. Skróty do danych poza OneLake.`
      ),
      h3('Compute'),
      list(
        `<b>Snowflake.</b> Virtual warehouses: niezależne klastry do SQL. Rozmiar wybierasz Ty, resztą zarządza usługa.`,
        `<b>Databricks.</b> Kilka rodzajów do różnych obciążeń: SQL warehouses, compute jobów i notebooków, pipelines. Serverless albo na Twoim koncie chmurowym.`,
        `<b>Fabric.</b> Wspólna pojemność (capacity) dzielona między silniki: Spark, Warehouse z T-SQL, Power BI.`
      ),
      h3('Transakcje'),
      list(
        `<b>Snowflake.</b> Transakcje na wielu instrukcjach (BEGIN, COMMIT, ROLLBACK). Jedyny poziom izolacji dla tabel to READ COMMITTED.`,
        `<b>Databricks.</b> Każdy commit Delta jest atomowy dla jednej tabeli, odczyt ma snapshot isolation. Transakcje na wielu instrukcjach i tabelach istnieją, ale mają dodatkowe wymagania (ramka na końcu tej części).`,
        `<b>Fabric.</b> Warehouse: pełne transakcje ACID na wielu tabelach. Lakehouse: bez transakcji na wielu tabelach.`
      ),
      h3('Utrzymanie tabel'),
      list(
        `<b>Snowflake.</b> Po stronie usługi: mikropartycji nie definiujesz ani nie utrzymujesz. Time Travel ustawiasz jedną liczbą.`,
        `<b>Databricks.</b> OPTIMIZE i VACUUM uruchamiasz sam albo robi to predictive optimization na tabelach managed. Retencję plików i logu ustawiasz osobno.`,
        `<b>Fabric.</b> Warehouse jest zarządzany przez usługę. Tabele Lakehouse to tabele Delta, więc dotyczą ich te same pojęcia co w tym rozdziale. Szczegółów utrzymania w Fabric nie sprawdzano.`
      ),
      h3('Mocna strona (ocena)'),
      list(
        `<b>Snowflake.</b> Hurtownia SQL z minimalną obsługą. Dobra, gdy zespół pracuje głównie w SQL i dbt, a dane są strukturalne.`,
        `<b>Databricks.</b> Inżynieria danych w kodzie, streaming i ML na tych samych danych, pełna kontrola nad formatem i compute.`,
        `<b>Fabric.</b> Jeden SaaS od pobrania danych do raportu, ścisła integracja z Power BI i ekosystemem Microsoft.`
      ),
      p(`Zestawienie opiera się na dokumentacji trzech dostawców z listopada 2026. Punkt „Mocna strona” to ocena inżynierska, a nie cytat. Platformy szybko się do siebie zbliżają, więc szczegóły warto sprawdzać na bieżąco.`),
      h3('Otwarte formaty: wybór nie musi być ostateczny'),
      list(
        `Snowflake dokumentuje tabele Apache Iceberg z plikami w Twoim magazynie oraz odczyt tabel zapisanych przez silniki Delta Lake (tabele Iceberg tworzone z plików Delta).`,
        `Databricks dokumentuje odczyt tabel Delta przez klientów Iceberg: funkcja UniForm dopisuje metadane Iceberg do tabeli Delta. Ten dostęp jest tylko do odczytu.`,
        `OneLake przechowuje tabele w Delta albo Iceberg i potrafi wystawić dane z Unity Catalog przez skróty, bez kopiowania.`
      ),
      p(`Sam format niczego jednak nie gwarantuje. Żeby drugi silnik przeczytał tabelę, muszą być spełnione trzy warunki. Silnik obsługuje funkcje, których tabela używa (na przykład deletion vectors albo column mapping), i jej wersję protokołu. Katalog tę tabelę wystawia. Tożsamość, która czyta, ma uprawnienia. To wniosek z protokołu Delta i dokumentacji, a nie cytat.`),
      p(`Dane można więc trzymać raz, a silnik dobierać do rodzaju pracy. Ceną jest złożoność: dwa katalogi, dwa modele uprawnień i ograniczenia zgodności, które trzeba sprawdzić dla konkretnych wersji.`),
      h3('Cztery sytuacje'),
      p(`Poniższe przykłady są wymyślone, a rekomendacje to ocena inżynierska. Liczy się to, czy uzasadnienie wynika z wymagań.`),
      p(`<b>Mały zespół SQL.</b> Pięciu analityków i dwóch inżynierów. Dane są strukturalne i przychodzą z systemów transakcyjnych raz na dobę. Cała logika jest w SQL i dbt, a ML i streamingu nikt nie planuje.`),
      p(`<b>Rekomendacja: Snowflake.</b> To praca dla klasycznej hurtowni. Najwięcej daje platforma, która zdejmuje z małego zespołu utrzymanie plików i compute. Przepisywanie działającego SQL na PySparka niczego nie poprawi. Zastrzeżenie: Databricks SQL z serverless SQL warehouse i dbt też obsłuży ten przypadek. Rozstrzygają koszty, istniejące umowy i umiejętności zespołu, a nie lista funkcji.`),
      p(`<b>Streaming, ML i pliki.</b> Platforma zbiera zdarzenia z aplikacji w czasie zbliżonym do rzeczywistego. Zespół data science trenuje modele w Pythonie na surowych danych, a część danych to pliki JSON i obrazy. Firma chce otwartego formatu na własnym koncie chmurowym.`),
      p(`<b>Rekomendacja: Databricks.</b> Streaming, kod w Pythonie, dane niestrukturalne i otwarty format na własnym koncie: do takich wymagań zbudowano lakehouse. Ceną jest więcej decyzji po stronie zespołu: rodzaje compute, układ tabel, retencja. Bez inżynierów, którzy to udźwigną, przewaga zamienia się w koszt.`),
      p(`<b>Firma w ekosystemie Microsoft.</b> Średnia firma pracuje w Microsoft 365, raportuje w Power BI i ma jednego inżyniera danych. Chce jednego rozwiązania od pobrania danych do raportu, bez składania go z kilku usług.`),
      p(`<b>Rekomendacja: Microsoft Fabric.</b> Wymaganiem jest prostota i integracja z tym, co firma już ma. Fabric daje pobieranie, przetwarzanie, hurtownię i Power BI jako jeden SaaS na wspólnym magazynie, a Direct Lake czyta tabele Delta bez kopiowania do modelu. Gdy pojawią się ciężkie obciążenia inżynierskie albo ML, można rozważyć dołożenie Databricks. Zgodność funkcji tabel i uprawnienia trzeba wtedy sprawdzić dla konkretnego przypadku.`),
      p(`<b>Działająca hurtownia i nowy zespół.</b> Firma od lat raportuje w Snowflake i jest zadowolona. Nowy zespół chce trenować modele i przetwarzać duże logi w Sparku. Zarząd pyta, czy trzeba wszystko migrować na jedną platformę.`),
      p(`<b>Rekomendacja: nie migrować.</b> Migracja działającej hurtowni to duży koszt bez korzyści dla raportowania. Druga platforma też kosztuje, więc nie jest odpowiedzią domyślną. Najpierw trzeba ustalić, czego dokładnie potrzebuje nowy zespół i czy obsłuży to obecna platforma: Snowflake ma własne narzędzia do Pythona i ML (Snowpark, Snowflake ML). Jeśli potrzeba biznesowa uzasadnia Sparka, drugi silnik i dane współdzielone w otwartym formacie są rozsądniejsze niż migracja. Dwie platformy to dwa modele uprawnień i dwa rachunki. Trzeba też ustalić, który katalog jest właścicielem której tabeli.`),
      h3('Kolejność pytań przy wyborze'),
      steps(
        `Jaka to praca: SQL, kod, streaming, ML?`,
        `Kto będzie tym pracował: analitycy, inżynierowie, obie grupy?`,
        `Co firma już ma i za co płaci?`,
        `Ile kontroli potrzeba nad compute i formatem, a ile obsługi zespół udźwignie?`
      ),
      p(`Nazwa platformy pada na końcu. Pytanie „która platforma jest lepsza” nie ma odpowiedzi bez tych czterech.`),
      h3('Głębiej: co od której wersji'),
      p(`W całym rozdziale numery wersji były odkładane na później. Tu są zebrane w jednym miejscu. Dotyczą <b>Databricks Runtime</b>, czyli oprogramowania działającego na compute. Na serverless wersji nie wybierasz, więc pytanie o numer dotyczy głównie compute klasycznego.`),
      table(
        ['Funkcja', 'Od wersji Databricks Runtime', 'Część'],
        versions.map(v => [v.feature, v.since, String(part(v.where))]),
        'Według dokumentacji Databricks dla AWS, stan na listopad 2026. LTS oznacza wersję z długim wsparciem. Przed użyciem sprawdź dokumentację dla swojej wersji i chmury.'
      ),
      deeper(
        'Transakcje na wielu tabelach',
        `Klasyczny commit Delta dotyczy jednej tabeli. Databricks dokumentuje też transakcje na wielu instrukcjach i tabelach, zapisywane jako <code>BEGIN ATOMIC … END</code> albo <code>BEGIN TRANSACTION … COMMIT</code>. Wymagają tabel managed z włączoną funkcją tabeli o nazwie catalog commits. Strona dokumentacji nie podaje, czy funkcja jest ogólnie dostępna, więc przed użyciem trzeba to sprawdzić.`
      ),
      deeper(
        'Gdy doświadczenie jest z hurtowni',
        `Kto na produkcji pracował z hurtownią, a Delta Lake zna z nauki, może na rozmowie powiedzieć to wprost i pokazać, że rozumie mechanizm. Hurtownia daje transakcje jako usługę. Delta Lake robi to samo logiem transakcyjnym obok plików Parquet: atomowe commity, wersje, wykrywanie konfliktów między piszącymi.`,
        `Praktyczna różnica: pliki są Twoje, więc układ danych i retencja to decyzje projektowe. Rozsądny punkt wyjścia to tabele managed w Unity Catalog z predictive optimization, a o kluczach klastrowania i retencji VACUUM warto pomyśleć na początku, a nie po pierwszym wolnym zapytaniu.`
      )
    ]
  }
];
