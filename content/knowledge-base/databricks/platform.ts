import { deeper, figure, h3, known, list, p, sql, table, warn } from '../blocks';
import type { KbSection } from '../types';
import { part, readable, recordings, uc } from './example';

/** Części 11–13: Databricks jako platforma produkcyjna. Podział na konta, rodzaje compute, Unity Catalog. */

const salesObjects = [...uc.tables.filter(t => t.schema === 'sales').map(t => t.name), ...uc.volumes.filter(v => v.schema === 'sales').map(v => `${v.name} (wolumen)`)];
const reads = (names: string[]) => (names.length ? names.join(', ') : 'nic');
const grantRows = [
  [`katalogu ${uc.catalog}`, 'tak', reads(readable('catalog', true))],
  [`schemacie ${uc.catalog}.sales`, 'tak', reads(readable('schema', true))],
  [`tabeli ${uc.catalog}.sales.orders`, 'tak', reads(readable('table', true))],
  [`katalogu ${uc.catalog}`, 'nie', reads(readable('catalog', false))]
];

export const platform: KbSection[] = [
  {
    id: 'control-compute-storage',
    title: 'Databricks od środka: control plane, compute plane i storage',
    blocks: [
      p(`Do tej pory patrzyliśmy na jedną tabelę. Teraz na platformę, która takie tabele obsługuje. Zaczynamy od pytania, które dział bezpieczeństwa zadaje jako pierwsze: gdzie są nasze dane i kto je przetwarza?`),
      p(`W Snowflake odpowiedź jest krótka: wszystko jest w usłudze. Architektura ma trzy warstwy (storage, compute i cloud services) i wszystkie trzy prowadzi Snowflake. Databricks ma te same trzy role, ale rozkłada je na dwa konta chmurowe: swoje i Twoje.`),
      p(`Jedno słowo będzie potrzebne od razu. Zespół pracuje w <b>workspace</b>: to środowisko pracy z notebookami, jobami i compute. Najczęstszy wariant, nazywany klasycznym, trzyma magazyn danych na Twoim koncie chmurowym.`),
      table(
        ['Rola', 'W Snowflake', 'W Databricks', 'Na czyim koncie chmurowym'],
        [
          ['Zarządzanie: interfejs, katalog, harmonogram', 'Cloud services', '<b>Control plane</b>', 'Databricks'],
          ['Liczenie zapytań i jobów', 'Virtual warehouses', '<b>Compute plane</b>: serverless albo classic', 'Serverless: Databricks. Classic: Twoje'],
          ['Przechowywanie danych', 'Database storage', '<b>Storage</b>: object storage z plikami tabel', 'W klasycznym workspace: Twoje']
        ],
        'Trzy role i ich miejsce. Kolumna ze Snowflake to punkt zaczepienia, a nie równoważność.'
      ),
      figure(`Ilustracja. Uproszczona mapa według dokumentacji Databricks dla AWS. Na Azure i GCP podział jest analogiczny. To nie jest diagram sieci.`, {
        kind: 'clusters',
        panels: [
          {
            label: 'Na koncie Databricks',
            nodes: [
              { name: 'Control plane', note: 'aplikacja webowa i API, Unity Catalog, Lakeflow Jobs, notebooki i zapytania' },
              { name: 'Serverless compute plane', note: 'serverless SQL warehouses, serverless dla notebooków, jobów i pipeline\'ów' }
            ]
          },
          {
            label: 'Na Twoim koncie chmurowym',
            nodes: [{ name: 'Classic compute plane', note: 'klastry do jobów i notebooków, SQL warehouses typu pro i classic' }],
            shared: 'Storage: pliki tabel, wolumeny z plikami, workspace storage'
          }
        ]
      }),
      list(
        `<b>Control plane</b> to usługi, którymi Databricks zarządza na własnym koncie: interfejs, harmonogram jobów, katalog z uprawnieniami, przechowywanie kodu notebooków. Zapytań na Twoich tabelach nie liczy. Wysyła polecenia do compute plane i to tam odbywa się liczenie.`,
        `<b>Serverless compute plane.</b> Maszyny, które liczą, działają na koncie Databricks. Nie tworzysz ich w swojej chmurze i nie konfigurujesz. Dane nadal są czytane z magazynu, w którym leżą.`,
        `<b>Classic compute plane.</b> Maszyny działają na Twoim koncie chmurowym i w Twojej sieci. Databricks je uruchamia i wyłącza. Ty wybierasz typy maszyn i odpowiadasz za konfigurację sieci. Rachunki są wtedy dwa: Databricks rozlicza użycie platformy w jednostkach DBU, a dostawca chmury osobno liczy za same maszyny.`,
        `<b>Storage.</b> Dane tabel leżą w object storage jako pliki w otwartym formacie. W klasycznym workspace jego magazyn jest na Twoim koncie.`
      ),
      warn(
        'Serverless mówi, gdzie działa compute, a nie gdzie leżą dane',
        `Przejście na serverless SQL warehouse nie przenosi plików tabel. Zmienia się tylko miejsce, w którym działają maszyny liczące zapytania.`,
        `Wyjątek, o którym warto wiedzieć: obok klasycznego istnieje workspace typu serverless. Korzysta z domyślnego magazynu zarządzanego w całości przez Databricks. Szczegóły, na przykład sieć i nazwy zasobów, zależą od chmury.`
      ),
      h3('Konto, workspace, metastore'),
      p(`Trzy słowa wracają w każdej rozmowie o Databricks i warto je od razu rozdzielić.`),
      list(
        `<b>Konto</b> Databricks to poziom najwyższy: rozliczenia, użytkownicy, lista workspace'ów. Uwaga na słowo: to poziom ponad środowiskami, a nie pojedyncze środowisko.`,
        `<b>Workspace</b> to środowisko pracy dla określonej grupy użytkowników. Konto może mieć wiele workspace'ów, na przykład osobne dla dev i prod.`,
        `<b>Metastore</b> Unity Catalog to rejestr tabel i uprawnień na poziomie konta. Można go podpiąć do wielu workspace'ów w tym samym regionie.`
      ),
      p(`Z tego podziału wynika ważna rzecz. Tabela i jej uprawnienia nie należą do jednego workspace'u. Są wspólne dla wszystkich workspace'ów podpiętych do tego samego metastore. Workspace z innym metastore, na przykład w innym regionie, ich nie widzi.`),
      known(
        'W Snowflake',
        `Control plane odpowiada warstwie cloud services, a SQL warehouse to odpowiednik virtual warehouse. Serverless jest najbliżej doświadczenia ze Snowflake: bierzesz compute i nie widzisz maszyn.`,
        `Analogia kończy się w trzech miejscach. Storage nie jest częścią usługi w tym samym sensie: pliki leżą w otwartym formacie i inne silniki mogą je czytać, o ile obsługują funkcje użyte w tabeli i mają do niej uprawnienia. Compute bywa na Twoim koncie, z Twoją siecią i Twoim rachunkiem od dostawcy chmury. I compute to nie tylko SQL: ten sam katalog obsługuje joby w Pythonie, streaming i modele.`
      )
    ]
  },
  {
    id: 'compute',
    title: 'Rodzaje compute i SQL warehouses',
    blocks: [
      p(`W Snowflake compute ma jedną postać: virtual warehouse. Wybierasz rozmiar i na tym koniec. Databricks ma kilka rodzajów compute, bo obsługuje więcej niż SQL: joby w Pythonie, notebooki, streaming, pipeline'y.`),
      p(`Nie trzeba znać wszystkich opcji na pamięć. Wystarczy zacząć od pytania: jaka to praca?`),
      table(
        ['Rodzaj pracy', 'Compute'],
        [
          ['Dashboardy i SQL analityków', 'SQL warehouse, najlepiej serverless'],
          ['Nocny job ETL w PySparku', 'Compute jobów: serverless albo job cluster'],
          ['Praca interaktywna w notebooku', 'Serverless dla notebooków albo klaster all-purpose'],
          ['Przyrostowy pipeline między warstwami', 'Lakeflow pipelines, compute zarządza platforma']
        ],
        'Zalecenia według dokumentacji Databricks z listopada 2026. Dostępność serverless zależy od regionu i konfiguracji workspace.'
      ),
      h3('Dwa warianty: serverless i classic'),
      p(`Prawie każdy rodzaj compute występuje w dwóch wariantach i to rozróżnienie znasz już z poprzedniej części. <b>Serverless</b>: maszyny działają u Databricks, niczego nie konfigurujesz. <b>Classic</b>: maszyny działają na Twoim koncie, a Ty wybierasz ich typy, liczbę i wersję <b>Databricks Runtime</b>, czyli zestawu oprogramowania ze Sparkiem, który na nich pracuje.`),
      h3('SQL warehouse'),
      p(`To compute do zapytań SQL: edytor SQL, dashboardy, narzędzia BI, dbt. Z całej listy jest najbliżej tego, co znasz. Rozmiary nazywają się jak rozmiary ubrań, od 2X-Small w górę. Ma <b>scaling</b>: najmniejszą i największą liczbę klastrów, między którymi warehouse sam się skaluje, gdy rośnie liczba równoległych zapytań. Zapytanie, dla którego brakuje mocy, czeka w kolejce. Ma też <b>auto stop</b>: wyłącza się po zadanym czasie bezczynności.`),
      p(`Są trzy typy: serverless, pro i classic. Databricks zaleca serverless tam, gdzie jest dostępny. Dokumentacja podaje dla niego start zwykle w 2–6 sekund, a dla typu pro około 4 minut.`),
      p(`To nie jest compute ogólnego przeznaczenia. Notebook podpięty do SQL warehouse wykona tylko komórki SQL i Markdown. Komórki w Pythonie nie uruchomi.`),
      known(
        'W Snowflake',
        `SQL warehouse to odpowiednik virtual warehouse. Rozmiar działa podobnie, auto stop to znany Ci auto-suspend, a scaling przypomina multi-cluster warehouse: więcej klastrów obsługuje więcej zapytań naraz.`,
        `Analogia kończy się na zakresie. W Snowflake warehouse wykonuje wszystko. W Databricks SQL warehouse wykonuje tylko SQL. Job w PySparku, notebook z Pythonem i pipeline potrzebują innego rodzaju compute, choć czytają te same tabele.`
      ),
      h3('Compute jobów'),
      p(`Zaplanowany job, na przykład nocny ETL w PySparku, uruchamia się na compute tworzonym dla tego przebiegu. W wariancie klasycznym to <b>job cluster</b>: powstaje na start joba i znika po nim. Wybierasz wtedy wersję Databricks Runtime, typy i liczbę maszyn oraz autoskalowanie. W wariancie serverless maszyn nie konfigurujesz wcale.`),
      p(`Serverless ma swoją cenę: mniej narzędzi diagnostycznych i mniej ustawień Sparka do zmiany.`),
      h3('Compute do pracy interaktywnej'),
      p(`Do eksploracji i pisania kodu potrzebny jest compute, który odpowiada od razu i obsługuje Pythona, SQL, Scalę i R. W workspace z Unity Catalog nowe notebooki domyślnie korzystają z serverless. Wariant klasyczny to <b>klaster all-purpose</b>: ktoś musi go włączyć, wyłączyć i opłacić także wtedy, gdy stoi bezczynnie.`),
      p(`Klaster all-purpose współdzielony przez zespół jest wygodny, ale produkcyjne joby na nim to zły pomysł. Konkurują o zasoby z ludźmi i zależą od klastra, który ktoś zmienia ręcznie. To rada praktyczna, a nie reguła z dokumentacji.`),
      h3('Pipelines'),
      p(`Przetwarzanie przyrostowe między warstwami można oddać Lakeflow pipelines: deklarujesz tabele, a platforma sama zarządza compute. Ten model opisuje część ${part('lakeflow')}.`),
      p(`Niezależnie od rodzaju compute wszystkie czytają te same tabele z tego samego katalogu. Analityk na SQL warehouse i nocny job na job clusterze widzą tę samą tabelę <code>orders</code> w tej samej wersji.`),
      deeper(
        'SQL warehouse w liczbach',
        `Dokumentacja Databricks podaje domyślny auto stop 10 minut dla typu serverless i 45 minut dla typów pro i classic. Dla typów pro i classic zaleca jeden klaster na każde 10 równoległych zapytań. Kolejka mieści najwyżej 1000 zapytań.`,
        `Bezczynny warehouse, który jeszcze się nie wyłączył, nadal nalicza opłaty: DBU dla Databricks i koszt instancji u dostawcy chmury.`
      ),
      deeper(
        'Ograniczenia serverless dla jobów i notebooków',
        `Na serverless nie ma Spark UI, czyli interfejsu Sparka do podglądania wykonania. Zastępuje go query profile: plan zapytania z metrykami. Działa tylko API o nazwie Spark Connect. Ustawień Sparka do zmiany jest niewiele.`
      ),
      deeper(
        'Photon i nazwy, które zmieniają się częściej niż architektura',
        `<b>Photon</b> to wektorowy silnik zapytań wbudowany w Databricks, zgodny z API Sparka. Działa we wszystkich typach SQL warehouse. Nie zmienia Twojego kodu, tylko sposób, w jaki jest wykonywany.`,
        `Compute klasyczny ma w dokumentacji dwa zestawy nazw: starsze „all-purpose cluster” i „job cluster” oraz nowsze tryby dostępu „standard” (współdzielony) i „dedicated” (dla jednego użytkownika lub grupy). W rozmowach częściej padają te pierwsze.`,
        `SQL warehouse nazywał się wcześniej SQL endpoint. Git folders to dawne Repos. Bundles to dawne Databricks Asset Bundles. Warto znać obie nazwy, bo ogłoszenia o pracę są starsze niż dokumentacja.`
      )
    ]
  },
  {
    id: 'unity-catalog',
    title: 'Unity Catalog: nazwy, uprawnienia i governance',
    blocks: [
      p(`Tabela to pliki w magazynie. Kto może je czytać? Gdyby decydowały o tym uprawnienia do magazynu, każdy silnik i każdy workspace pilnowałby dostępu po swojemu. A uprawnienie do pliku nie umie powiedzieć „ta osoba widzi tabelę, ale bez kolumny z adresem e-mail”.`),
      p(`<b>Unity Catalog</b> rozwiązuje to jednym rejestrem obiektów i jednym miejscem nadawania uprawnień. To warstwa <b>governance</b> wbudowana w Databricks, czyli nadzór nad danymi: kto ma do nich dostęp, skąd pochodzą i co się z nimi dzieje.`),
      h3('Trzy poziomy nazw'),
      p(`Obiekty mają trzyczłonowe nazwy: <code>katalog.schemat.obiekt</code>. To ten sam pomysł co <code>baza.schemat.tabela</code> w Snowflake, a katalog jest odpowiednikiem bazy. Nasza tabela zamówień nazywa się w pełni <code>${uc.catalog}.sales.orders</code>.`),
      h3('Uprawnienia: komplet na całej drodze'),
      p(`Analityk ma czytać tabelę <code>${uc.catalog}.sales.orders</code>. Musi mieć uprawnienie na każdym kroku drogi do niej.`),
      figure(`Ilustracja. Droga do tabeli <code>${uc.catalog}.sales.orders</code> i uprawnienie potrzebne na każdym poziomie. Nazwy obiektów wymyślone.`, {
        kind: 'path',
        steps: [
          { name: 'Katalog', note: 'Wymaga USE CATALOG.', options: [uc.catalog], pick: 0 },
          { name: 'Schemat', note: 'Wymaga USE SCHEMA.', options: uc.schemas, pick: 0 },
          { name: 'Tabela', note: 'Wymaga SELECT, nadanego na tabeli albo wyżej.', options: salesObjects, pick: 0 }
        ],
        total: 'Komplet do odczytu: USE CATALOG, USE SCHEMA i SELECT.'
      }),
      sql('GRANT USE CATALOG ON CATALOG prod\n  TO `analysts`;\nGRANT USE SCHEMA ON SCHEMA prod.sales\n  TO `analysts`;\nGRANT SELECT ON TABLE prod.sales.orders\n  TO `analysts`;', 'Komplet uprawnień dla grupy analysts'),
      p(`Uprawnienia nadaje się użytkownikowi, grupie albo service principalowi, czyli tożsamości technicznej, na której działają automaty. W przykładzie dostaje je grupa <code>analysts</code>.`),
      p(`Uprawnienia <b>dziedziczą się w dół</b>. <code>SELECT</code> nadany na katalogu albo schemacie obejmuje obiekty w środku, obecne i przyszłe. Uprawnienia <code>USE</code> same nie dają dostępu do danych, ale bez nich nie da się w ogóle dojść do obiektu.`),
      table(
        ['SELECT nadany na', 'USE CATALOG i USE SCHEMA na sales', 'Analityk przeczyta'],
        grantRows,
        `Model reguły z dokumentacji. Katalog ${uc.catalog} ma jeszcze schematy finance (tabela invoices) i support (tabela call_recordings). Na nich analityk nie ma USE SCHEMA.`
      ),
      p(`Pierwszy wiersz zaskakuje najczęściej. <code>SELECT</code> na katalogu obejmuje też tabelę <code>${uc.catalog}.finance.invoices</code>. Analityk nie ma jednak <code>USE SCHEMA</code> na <code>${uc.catalog}.finance</code>, więc jej nie przeczyta.`),
      known(
        'W Snowflake',
        `W Snowflake nadajesz <code>USAGE</code> na bazie i schemacie oraz <code>SELECT</code> na tabeli. Unity Catalog działa tak samo: <code>USE CATALOG</code>, <code>USE SCHEMA</code>, <code>SELECT</code>.`,
        `Analogia kończy się w dwóch miejscach. Pierwsze: komu się nadaje. W Snowflake uprawnienia dostaje rola, a role układa się w hierarchię. W Unity Catalog dostaje je użytkownik, grupa albo service principal, więc to grupy grają rolę, którą znasz z ról.`,
        `Drugie: magazyn. W Snowflake dane i uprawnienia siedzą w jednej usłudze, więc uprawnień nie da się obejść. Tu pliki leżą w magazynie chmurowym. Kto dostanie bezpośredni dostęp do magazynu, ominie Unity Catalog. Dlatego dostęp do magazynu dostaje katalog, a nie ludzie.`
      ),
      h3('Tabela managed i tabela external: kto odpowiada za pliki'),
      p(`Przy tworzeniu tabeli rozstrzyga się jedno pytanie: kto odpowiada za jej pliki. Są dwa warianty.`),
      table(
        ['', 'Managed', 'External'],
        [
          ['Lokalizacja plików', 'Wybiera Unity Catalog', 'Wskazujesz Ty'],
          ['Czym zarządza katalog', 'Odczytem, zapisem, lokalizacją i optymalizacją', 'Tylko metadanymi i dostępem'],
          ['Po <code>DROP TABLE</code>', 'Pliki są usuwane po okresie odzyskiwania (domyślnie 7 dni). Do tego czasu działa <code>UNDROP TABLE</code>', 'Pliki zostają w magazynie']
        ]
      ),
      p(`Tabela managed zachowuje się jak zwykła tabela w Snowflake: o pliki nie pytasz, zajmuje się nimi platforma. Różnica jest jedna: pliki nadal mają otwarty format. Databricks w większości przypadków zaleca właśnie ten wariant. Część funkcji działa wyłącznie na tabelach managed: predictive optimization z części ${part('male-pliki-optimize')}, automatyczny liquid clustering i transakcje na wielu instrukcjach.`),
      p(`External wybiera się wtedy, gdy pliki muszą leżeć w konkretnym miejscu albo zapisuje je system spoza Databricks. Ceną jest to, że OPTIMIZE i VACUUM planujesz sam.`),
      h3('Wolumeny: pliki pod tym samym nadzorem'),
      p(`Wracają nagrania z infolinii z części ${part('platforma')}. Pliki MP3 nie są tabelą, ale też wymagają nazwy i uprawnień. Służy do tego <b>wolumen</b>: obiekt Unity Catalog dla danych, które nie są tabelaryczne.`),
      list(
        `Wolumen leży w schemacie, tak jak tabela: <code>${uc.catalog}.support.recordings</code>.`,
        `Pliki mają ścieżkę <code>/Volumes/katalog/schemat/wolumen/ścieżka</code>, na przykład <code>${recordings.volumePath}/${recordings.rows[0][1]}</code>.`,
        `Ma osobne uprawnienia: <code>READ VOLUME</code> do odczytu plików. <code>SELECT</code> na tabeli z metadanymi nie daje dostępu do samych nagrań.`,
        `Tak jak tabele, wolumeny są managed (magazynem zarządza Databricks) albo external (nadzór nad istniejącą lokalizacją w object storage).`
      ),
      h3('Co jeszcze należy do governance'),
      list(
        `<b>Wiersze i kolumny.</b> Filtry wierszy i maski kolumn ograniczają to, co użytkownik widzi w tabeli. W Snowflake znasz to jako row access policies i masking policies. Są też polityki oparte na atrybutach (ABAC, attribute-based access control).`,
        `<b>Lineage</b>, czyli pochodzenie danych. Unity Catalog automatycznie zapisuje, z czego powstała tabela i kolumna. Dane są w tabelach systemowych <code>system.access.table_lineage</code> i <code>system.access.column_lineage</code>.`,
        `<b>Audyt</b>, czyli kto i co zrobił: <code>system.access.audit</code>.`,
        `<b>Odkrywanie danych.</b> Uprawnienie <code>BROWSE</code> pozwala zobaczyć, że obiekt istnieje, i poprosić o dostęp, bez prawa do czytania danych.`
      ),
      deeper(
        'Pozostałe obiekty i formaty',
        `Poza tabelami i wolumenami katalog obejmuje funkcje i modele. Bezpośrednio pod metastore leżą między innymi storage credentials i external locations, czyli opis tego, jak katalog dostaje się do magazynu.`,
        `Tabele managed mogą być w formacie Delta Lake albo Apache Iceberg. Każdy obiekt ma właściciela, który ma do niego wszystkie uprawnienia i może nadawać je innym.`,
        `W starszych projektach spotkasz nazwę Hive metastore. To wcześniejszy rejestr tabel, osobny dla każdego workspace'u. Unity Catalog jest wspólny dla wielu workspace'ów i obejmuje więcej niż tabele.`
      )
    ]
  }
];
