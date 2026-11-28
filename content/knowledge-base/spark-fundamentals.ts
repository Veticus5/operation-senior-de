import * as lesson from '../spark/fundamentals/lesson';
import { deeper, figure, h3, known, list, p, python, sql, steps, table, warn } from './blocks';
import type { KbChapter } from './types';

/**
 * Knowledge Base, rozdział: Apache Spark Fundamentals.
 *
 * Zakres jest ten sam co w lekcji 00, ale to osobny tekst: podręcznik do czytania i powtórek, bez interakcji.
 * Dane przykładów (rozmiary zbioru i maszyny, warianty klastra, kod PySpark, warstwy i miejsca uruchomienia,
 * scenariusze wyboru narzędzia) są importowane z lekcji, żeby oba materiały pokazywały te same liczby.
 * Proza jest napisana od nowa.
 *
 * Skąd są fakty: docs/verified-facts.md, sekcja „Lekcja 00". Rozdział nie wprowadza nowych faktów.
 * Wartości domyślne dotyczą Apache Spark 4.3.0. Tabele z liczbami są ilustracjami i tak są podpisane.
 * Pomiary to dwa wiersze z labs/interview_bank/spark_checks.py („12 partycji na local[3]" i zapytanie policzone
 * przez driver), oba podane z zakresem.
 *
 * Kod ma linie do 44 znaków, żeby w PDF na telefon nie trzeba było go zawijać (pilnuje tego test).
 */

const { fit, cluster, stack, choose } = lesson;

/** Podpis werdyktu z lekcji dla zbioru wczytanego w całości. */
const FIT_LABEL = { ok: 'mieści się z dużym zapasem', risk: 'mieści się tylko na papierze', no: 'nie mieści się' } as const;
const chunks = (gb: number) => Math.round((gb * 1024) / fit.chunkMb);

/** Ten sam rachunek co w symulacji klastra z lekcji: rdzenie, taski naraz, tury i rdzenie bez pracy. */
const clusterRun = (executors: number, partitions: number, cores = cluster.coresPerExecutor) => {
  const slots = executors * cores;
  const busy = Math.min(partitions, slots);
  return { slots, tasks: partitions, busy, rounds: Math.ceil(partitions / slots), idle: slots - busy };
};
/** Warianty z tabeli równoległości: [executory, partycje]. Wszystkie wartości są opcjami symulacji z lekcji. */
const clusterCases: [number, number][] = [
  [2, 8],
  [4, 8],
  [4, 2],
  [1, 16]
];
const [waiting, allAtOnce, idle, oneExecutor] = clusterCases.map(([e, n]) => clusterRun(e, n));
/** Przykład w większej skali: 8 executorów po 4 rdzenie i 4 partycje. */
const big = clusterRun(8, 4, 4);

export const sparkFundamentals: KbChapter = {
  id: 'spark-fundamentals',
  area: 'spark',
  title: lesson.meta.title,
  subtitle: 'Po co istnieje Spark, kto w nim wykonuje pracę, czym jest DataFrame i kiedy sięgnąć po Sparka zamiast po pandas albo hurtownię.',
  lessonId: lesson.meta.id,
  checked: '2026-11-26',
  lead: [
    `Ten rozdział buduje model, na którym stoi cała dalsza wiedza o Sparku: po co ten silnik istnieje, kto w nim wykonuje pracę i jak nazywają się części, które hurtownia danych przed Tobą ukrywa.`,
    `Przykład jest jeden: wymyślony sklep, plik zamówień i dzienny przychód. Wartości domyślne dotyczą Apache Spark 4.3.0. Tam, gdzie Databricks albo serverless zachowują się inaczej, tekst mówi o tym wprost.`,
    `Liczby w tabelach i ilustracjach są dobrane do przykładu. Dwa wyniki z uruchomienia pochodzą z lokalnego testu i mają podany zakres.`
  ],
  sections: [
    {
      id: 'jedna-maszyna',
      title: 'Gdy dane rosną, a maszyna nie',
      blocks: [
        p(`Masz skrypt w pandas, który liczy dzienny przychód z pliku zamówień. Działa od roku, a plik rośnie. Co się stanie, gdy danych będzie dziesięć, a potem sto razy więcej?`),
        p(`W zwykłym użyciu pandas wczytuje cały zbiór do pamięci jednego procesu. Jego granicą jest więc pamięć jednej maszyny. Weźmy maszynę z ${fit.ramGb} GB pamięci i trzy rozmiary zbioru, liczone już po wczytaniu.`),
        table(
          ['Zbiór', `W całości, pamięć ${fit.ramGb} GB`, `Kawałki po ${fit.chunkMb} MB`],
          fit.sizes.map((gb, i) => [`${gb} GB`, FIT_LABEL[fit.verdicts[i].state], String(chunks(gb))]),
          'Ilustracja, nie pomiar. Rozmiary oznaczają dane po wczytaniu do pamięci.'
        ),
        p(`W pierwszym wierszu pandas jest najprostszym narzędziem. Drugi wygląda dobrze tylko na papierze: część operacji pandas tworzy po drodze kopie danych, więc potrzeba więcej pamięci, niż zajmuje sam zbiór. Trzeci zbiór jest ponad ${Math.floor(fit.sizes[2] / fit.ramGb)} razy większy niż pamięć maszyny.`),
        p(`Prawa kolumna pokazuje wyjście: liczyć dane kawałek po kawałku. W pamięci musi się wtedy zmieścić kawałek, a nie całość. Przy prostych operacjach, takich jak filtr, każdy kawałek da się policzyć osobno, więc można je rozdać wielu maszynom.`),
        h3('Samo pocięcie nie wystarcza'),
        list(
          `pandas też potrafi czytać plik porcjami. Według jego dokumentacji działa to dobrze, gdy porcje nie muszą prawie niczego ze sobą uzgadniać. Operacje takie jak <code>groupby</code> są wtedy dużo trudniejsze i dokumentacja odsyła do innych bibliotek.`,
          `Grupowanie i łączenie tabel muszą zestawić ze sobą wiersze z wielu kawałków, na przykład te z tym samym kluczem. Ktoś musi to uzgodnić.`,
          `Kawałek też może okazać się za duży dla pamięci.`,
          `Rozmiar pliku mówi niewiele. Plik na dysku, zwłaszcza skompresowany, bywa dużo mniejszy niż te same dane w pamięci.`
        ),
        p(`Dokumentacja pandas podpowiada też prostsze kroki, zanim zmienisz narzędzie: wczytać mniej danych, na przykład tylko potrzebne kolumny, i użyć oszczędniejszych typów. To odsuwa granicę, ale jej nie znosi.`),
        deeper(
          `Skąd ${fit.chunkMb} MB`,
          `To w Apache Spark wartość domyślna ustawienia <code>spark.sql.files.maxPartitionBytes</code>: tyle bajtów Spark najwyżej pakuje do jednego kawałka, gdy czyta pliki. Dotyczy tylko planowania odczytu. To nie jest ogólny limit rozmiaru kawałka ani zużycia pamięci.`
        )
      ]
    },
    {
      id: 'silnik-rozproszony',
      title: 'Więcej maszyn i silnik, który nimi kieruje',
      blocks: [
        p(`Pierwszy odruch to większa maszyna. To działa, dopóki taka maszyna istnieje i dopóki wystarcza, że całość liczy jeden komputer.`),
        p(`Druga droga to wiele zwykłych maszyn, z których każda liczy swoje kawałki w tym samym czasie. To <b>przetwarzanie rozproszone</b> (distributed processing). Ktoś musi wtedy pociąć dane, rozdać pracę, zebrać wyniki i powtórzyć to, co przepadło, gdy jedna z maszyn padnie w połowie. Pisanie tego ręcznie przy każdym zapytaniu nie wchodzi w grę. Tę pracę wykonuje silnik.`),
        p(`<b>Apache Spark</b> jest takim silnikiem, dostępnym jako open source. Bierze zapytanie zapisane w SQL albo w Pythonie, dzieli pracę na kawałki, rozdaje je maszynom i składa wynik. Sam nie przechowuje danych: czyta pliki z Twojego storage (Parquet, JSON, CSV i inne) i tam zapisuje wyniki. Nie kończy się też na SQL. Ten sam silnik obsługuje streaming, czyli dane napływające na bieżąco, i machine learning.`),
        known(
          'W Snowflake',
          `Snowflake też jest rozproszony, tylko tego nie widać. Wysyłasz SQL, a virtual warehouse, czyli niezależny klaster obliczeniowy, liczy go równolegle. Wybierasz tylko rozmiar. Klaster Sparka pełni tę samą rolę, ale jego części mają nazwy i da się je zobaczyć.`,
          `Analogia kończy się na danych. Snowflake sam zarządza tym, jak dane są zapisane i podzielone, a Ty widzisz tabele. Spark to silnik obliczeń, a nie magazyn. Za format plików i częściowo za ich podział na kawałki odpowiadasz Ty.`
        ),
        deeper(
          'Skąd się wziął Spark',
          `Powstał w 2009 roku jako projekt badawczy w AMPLab na UC Berkeley. Na początku 2010 roku został otwarty, a od 2013 należy do Apache Software Foundation.`,
          `Wcześniejszym standardem był MapReduce. Autorzy Sparka chcieli modelu, który obsłuży dużo więcej rodzajów zadań i tak samo poradzi sobie z awarią maszyny. Chodziło zwłaszcza o zadania, które przechodzą przez te same dane wiele razy: algorytmy iteracyjne, czyli powtarzające ten sam krok, i interaktywną analizę.`
        )
      ]
    },
    {
      id: 'driver-executory',
      title: 'Kto wykonuje pracę: driver, executory, partycje, taski',
      blocks: [
        p(`Uruchamiasz proste zapytanie: przeczytaj pliki zamówień, zostaw opłacone, zapisz wynik. Kto to liczy? Odpowiedź składa się z czterech słów.`),
        list(
          `<b>Partycja</b> (partition) to kawałek danych, taki jak w pierwszej części.`,
          `<b>Task</b> to przeliczenie jednej partycji.`,
          `<b>Executor</b> to proces roboczy na maszynie klastra. Wykonuje taski: czyta dane i liczy.`,
          `<b>Driver</b> to proces z Twoim programem. Układa plan, dzieli go na taski i rozdaje je executorom.`
        ),
        figure(`Ilustracja. Jedna aplikacja Sparka na początku i na końcu prostego zapytania. Liczba executorów, rdzeni i partycji jest dobrana do przykładu.`, {
          kind: 'clusters',
          panels: [
            {
              label: 'Start: driver rozdaje pracę',
              nodes: [
                { name: 'Driver', note: 'plan gotowy, 4 taski do rozdania' },
                { name: 'Executor 1', note: 'liczy partycje 1 i 2' },
                { name: 'Executor 2', note: 'liczy partycje 3 i 4' }
              ],
              shared: 'Storage: pliki zamówień, czytane w 4 partycjach'
            },
            {
              label: 'Koniec: wynik leży w storage',
              nodes: [
                { name: 'Driver', note: 'dostał statusy tasków, nie wiersze' },
                { name: 'Executor 1', note: 'zapisał swoje pliki wyniku' },
                { name: 'Executor 2', note: 'zapisał swoje pliki wyniku' }
              ],
              shared: 'Storage: pliki wyniku'
            }
          ]
        }),
        p(`W tym zapytaniu driver nie dotyka wierszy. Rozdaje taski i odbiera informację, że się skończyły. Wiersze czytają i zapisują executory.`),
        p(`Każda aplikacja ma jeden driver i własne executory. Maszyny przydziela im osobna usługa, <b>menedżer klastra</b> (cluster manager): Kubernetes, YARN albo wbudowany Spark Standalone.`),
        p(`Executory domyślnie działają tak długo, jak aplikacja. Ich liczba nie musi być stała. Dynamiczna alokacja, w Apache Spark domyślnie wyłączona, dokłada executory, gdy taski czekają w kolejce, i usuwa te, które stoją bezczynnie.`),
        warn('Słowo „partycja” znaczy tu co innego', `W Sparku partycja to kawałek danych w trakcie obliczeń. To nie jest partycja tabeli, po której hurtownia dzieli dane na dysku.`)
      ]
    },
    {
      id: 'rownoleglosc',
      title: 'Ile pracy idzie naraz: partycje i rdzenie',
      blocks: [
        p(`Od czego zależy, ile tasków liczy się jednocześnie? Od dwóch liczb naraz. Tasków jest tyle, ile partycji. Jeden rdzeń executora liczy jeden task naraz.`),
        p(`Przyjmijmy, że każdy executor ma ${cluster.coresPerExecutor} rdzenie, partycje są równe, a zapytanie to odczyt, filtr i zapis.`),
        table(
          ['Executory', 'Rdzenie', 'Taski', 'Naraz', 'Tury', 'Bez pracy'],
          clusterCases.map(([e, n]) => {
            const r = clusterRun(e, n);
            return [String(e), String(r.slots), String(r.tasks), String(r.busy), String(r.rounds), String(r.idle)];
          }),
          'Ilustracja, nie pomiar. „Bez pracy” to rdzenie, dla których zabrakło tasków. „Tura” to uproszczenie: prawdziwe taski kończą się w różnym czasie, a zwolniony rdzeń od razu bierze następny task.'
        ),
        p(`Pierwszy wiersz: ${waiting.tasks} tasków i ${waiting.slots} rdzenie, więc naraz liczą się ${waiting.busy}, a reszta czeka na wolny rdzeń. Drugi: każdy z ${allAtOnce.tasks} tasków ma własny rdzeń i kolejne executory niczego już nie przyspieszą. Trzeci: ${idle.idle} rdzeni stoi, bo nie ma więcej kawałków do rozdania. Czwarty: jeden executor liczy ${oneExecutor.tasks} tasków po ${oneExecutor.busy} naraz, w ${oneExecutor.rounds} turach. To samo w większej skali: 8 executorów po 4 rdzenie i 4 partycje to ${big.busy} taski naraz i ${big.idle} rdzeni bez pracy.`),
        p(`Reguła: <b>naraz liczy się najwyżej tyle tasków, ile jest wolnych rdzeni, i nigdy więcej, niż jest tasków.</b> Liczba partycji mówi więc, ile będzie tasków, a nie ile z nich działa jednocześnie.`),
        p(`Tę zasadę widać w lokalnym teście z labu <code>labs/interview_bank/spark_checks.py</code>: 12 partycji przy <code>local[3]</code> dało 12 tasków, z których jednocześnie działały najwyżej 3. Zakres: PySpark 4.0.1 i 4.3.0, ustawienia domyślne, jedna maszyna. <code>local[3]</code> to tryb lokalny, czyli jeden proces z trzema wątkami roboczymi, bez osobnych executorów. Wynik pokazuje samą zasadę, a nie zachowanie klastra.`),
        h3('Czego ten model nie pokazuje'),
        list(
          `<b>Etapy.</b> Zapytanie z grupowaniem albo joinem ma często kilka etapów (stages). Nowy etap zaczyna się tam, gdzie dane trzeba przegrupować między partycjami, na przykład po to, żeby wiersze z tym samym kluczem trafiły w jedno miejsce. To przegrupowanie nazywa się <b>shuffle</b>. Każdy etap ma własne taski, więc zasada „jeden task na partycję” obowiązuje w ramach etapu. Nie każdy join wymaga shuffle'u: mała tabela może zostać rozesłana do executorów w całości, a dane bywają już odpowiednio podzielone.`,
          `<b>Nierówne partycje.</b> Partycje rzadko są równe. Jedna wyraźnie większa od reszty potrafi zdominować czas całego zapytania.`,
          `<b>Konfiguracja.</b> Liczbę rdzeni executora ustawia <code>spark.executor.cores</code>. Dwa rdzenie to założenie przykładu, a nie wartość domyślna. „Jeden rdzeń na task” to wartość domyślna <code>spark.task.cpus</code>, którą też da się zmienić.`
        ),
        known(
          'W Snowflake: rozmiar warehouse',
          `W Snowflake wybierasz rozmiar warehouse. Każdy kolejny to więcej zasobów obliczeniowych i dwa razy więcej kredytów za godzinę. W Sparku odpowiada temu liczba i rozmiar executorów.`,
          `Dochodzi drugie ustawienie, którego w Snowflake nie dotykasz: liczba partycji. Zbyt mało partycji zostawia rdzenie bez pracy. Dokumentacja Sparka podaje jako punkt wyjścia 2–4 partycje na każdy rdzeń klastra.`
        )
      ]
    },
    {
      id: 'awarie',
      title: 'Gdy maszyna padnie w połowie',
      blocks: [
        p(`Im więcej maszyn, tym częściej któraś zawodzi w trakcie pracy. Silnik rozproszony musi to wytrzymać bez Twojego udziału. Spark robi to na poziomie taska.`),
        p(`Task, który się nie powiódł, Spark uruchamia ponownie. W Apache Spark całe uruchomione obliczenie, czyli <b>job</b>, zostaje przerwane dopiero po czwartej z rzędu porażce tego samego taska (<code>spark.task.maxFailures</code>, domyślnie 4).`),
        p(`Utraconą partycję da się odtworzyć, bo Spark wie, z jakich kroków powstała, i potrafi policzyć ją od nowa. Dlatego awaria jednego executora zwykle spowalnia zapytanie, zamiast je kończyć.`)
      ]
    },
    {
      id: 'pamiec-drivera',
      title: 'Wynik i pamięć drivera',
      blocks: [
        p(`Dotąd driver tylko koordynował. Zmienia się to, gdy poprosisz o wynik u siebie.`),
        p(`<code>collect()</code> i <code>toPandas()</code> ściągają wszystkie wiersze z executorów do drivera. A driver to jeden proces z ograniczoną pamięcią. Wraca problem z pierwszej części: całość w pamięci jednej maszyny. Dokumentacja ostrzega, że przy zbyt dużym zbiorze kończy się to błędem braku pamięci.`),
        figure(`Ilustracja. Dokąd trafia wynik tego samego zapytania. Wyróżnione kroki obciążają pamięć drivera.`, {
          kind: 'lanes',
          lanes: [
            {
              label: 'Wynik zapisany do storage',
              steps: [
                { name: 'Liczenie partycji', where: 'executory', hot: false },
                { name: 'Zapis plików wyniku', where: 'executory i storage', hot: false },
                { name: 'Statusy tasków', where: 'driver', hot: false }
              ]
            },
            {
              label: 'Wynik ściągnięty przez collect()',
              steps: [
                { name: 'Liczenie partycji', where: 'executory', hot: false },
                { name: 'Wysłanie wszystkich wierszy', where: 'z executorów do drivera', hot: true },
                { name: 'Cały wynik w pamięci', where: 'driver, jeden proces', hot: true }
              ]
            }
          ]
        }),
        p(`Apache Spark ma na to bezpiecznik: <code>spark.driver.maxResultSize</code>, domyślnie 1 GB. Gdy łączny rozmiar ściąganych wyników go przekroczy, job jest przerywany. Samo podniesienie limitu nie pomaga: wtedy grozi brak pamięci.`),
        p(`Praktyczna reguła: duży wynik zapisuj do tabeli albo plików. Do drivera ściągaj tylko to, co małe, na przykład kilka wierszy przez <code>take(n)</code> albo wynik po agregacji.`)
      ]
    },
    {
      id: 'dataframe',
      title: 'DataFrame: tabela opisana kodem',
      blocks: [
        p(`Tasków nie piszesz ręcznie i nie wskazujesz partycji. Pracujesz na <b>DataFrame</b>: tabeli z nazwanymi kolumnami i typami, której wiersze leżą w partycjach na wielu maszynach. Ty widzisz jedną tabelę, Spark widzi kawałki.`),
        p(`Oto dzienny przychód z pierwszej części, zapisany w PySparku, czyli w Pythonie.`),
        python(
          `orders = spark.read.parquet(\n    "s3://shop/orders/"\n)\npaid = orders.filter(\n    orders.status == "paid"\n)\ndaily = paid.groupBy("order_date").sum(\n    "amount"\n)\ndaily.write.parquet(\n    "s3://shop/daily_revenue/"\n)`,
          lesson.dataframe.codeTitle
        ),
        p(`A tak wygląda to samo zapytanie w SQL:`),
        sql(`CREATE TABLE daily_revenue AS\nSELECT order_date, SUM(amount)\nFROM orders\nWHERE status = 'paid'\nGROUP BY order_date;`),
        p(`Kod w Pythonie ma cztery instrukcje. Czytaj je od góry.`),
        steps(
          `<b>Odczyt.</b> Wskazujesz katalog plików Parquet, czyli plików, w których dane leżą kolumnami. <code>spark</code> to sesja: Twoje połączenie z silnikiem. <code>orders</code> to opis tabeli, a nie dane wczytane do pamięci Twojego programu.`,
          `<b>Filtr.</b> Powstaje nowy DataFrame z warunkiem. Poprzedniego nie zmieniasz. Każda operacja zwraca kolejny DataFrame, podobnie jak kolejne CTE w zapytaniu.`,
          `<b>Grupowanie i suma.</b> Żeby wiersze z tą samą datą spotkały się w jednym miejscu, Spark zwykle musi przegrupować dane między partycjami, chyba że są już podzielone po tej kolumnie. Decyduje o tym sam. Ty podajesz tylko klucz.`,
          `<b>Zapis.</b> Driver zamienia całość na plan i taski, a executory czytają partycje, liczą i zapisują pliki wynikowe. Liczenie wierszy rusza dopiero tutaj, a nie przy wcześniejszych instrukcjach. To osobny temat: lazy evaluation.`
        ),
        p(`Zapytanie możesz też przekazać Sparkowi jako SQL, przez <code>spark.sql("SELECT …")</code>. Według dokumentacji oba zapisy wykonuje ten sam silnik, więc wybór między nimi to kwestia wygody, a nie wydajności.`),
        known(
          'W pandas',
          `Nazwa jest ta sama, obiekt inny. W pandas dane leżą w pamięci Twojego procesu, a operacja wykonuje się od razu. W Sparku wiersze są rozłożone na partycje i liczą je executory.`,
          `Dlatego nie sięgniesz po wiersz numer 5: dane nie leżą u Ciebie i nie mają indeksu jak w pandas. Żeby zobaczyć wiersze, prosisz o nie przez <code>show()</code> albo <code>take(5)</code>.`
        )
      ]
    },
    {
      id: 'spark-pyspark-databricks',
      title: 'Apache Spark, PySpark i Databricks: trzy warstwy',
      blocks: [
        p(`Te trzy nazwy padają zamiennie, a oznaczają trzy różne warstwy. Najłatwiej to zobaczyć, gdy ten sam kod uruchomisz w trzech miejscach.`),
        figure(`Ilustracja. Ten sam kod w trzech miejscach: dwie górne warstwy zostają, zmienia się dolna. Schemat uproszczony: Databricks dokłada też własne elementy.`, {
          kind: 'stacks',
          columns: stack.places.map(place => ({
            label: place.label,
            layers: [
              { name: stack.api.role, text: stack.api.name },
              { name: stack.engine.role, text: stack.engine.name },
              { name: stack.placeRole, text: place.name }
            ]
          }))
        }),
        list(
          `<b>PySpark</b> to API Sparka w Pythonie: biblioteka, przez którą opisujesz DataFrame'y i zapytania. Obok niej są API w SQL, Scali i Javie.`,
          `<b>Apache Spark</b> to silnik. Planuje zapytanie i wykonuje je na driverze i executorach.`,
          `<b>Miejsce uruchomienia</b> decyduje o skali i o tym, kto odpowiada za maszyny.`
        ),
        h3('Trzy miejsca'),
        list(
          `<b>Laptop, tryb lokalny.</b> Jeden proces na Twojej maszynie, wątki zamiast executorów. Ustawienie <code>local[4]</code> to cztery wątki robocze i zero osobnych procesów executorów. Zasada „jeden task na partycję” działa tak samo, ale nie ma sieci ani osobnych maszyn, więc części zachowań klastra tu nie zobaczysz. Nadaje się do nauki, testów i małych danych.`,
          `<b>Własny klaster.</b> Maszyny przydziela menedżer klastra. Zespół sam je utrzymuje, dobiera wersję Sparka i konfigurację.`,
          `<b>Databricks.</b> Platforma zbudowana na Apache Spark. Uruchamia klastry za Ciebie i dokłada własne elementy, między innymi notebooki, zaplanowane joby i silnik Photon, zgodny z API Sparka.`
        ),
        warn(
          'Platforma to nie sam silnik',
          `Kod PySpark w dużej mierze przenosi się z własnego klastra na Databricks, ale środowisko nie jest identyczne. Wartości domyślne i dostępne funkcje bywają inne niż w Apache Spark, a serverless w Databricks udostępnia tylko API Spark Connect, o którym za chwilę.`,
          `Dlatego przy każdej wartości domyślnej warto wiedzieć, czego dotyczy: Apache Spark, Databricks czy serverless.`
        ),
        h3('Czy to Python liczy dane'),
        p(`Zwykle nie. Operacje na DataFrame, takie jak <code>filter</code> czy <code>groupBy</code>, wykonuje silnik działający w JVM, czyli w maszynie wirtualnej Javy. Python tylko je opisuje. W klasycznym PySparku Twój proces Pythona działa razem z driverem i steruje nim przez bibliotekę Py4J. Driver i executory to procesy JVM.`),
        p(`Wyjątek to własne funkcje Pythona, na przykład UDF (user-defined function). Dla nich executory uruchamiają procesy Pythona i przekazują im dane. Według dokumentacji takie procesy startują dopiero wtedy, gdy są potrzebne.`),
        p(`Jest też drugi tryb, <b>Spark Connect</b>. Twój program jest w nim osobnym klientem: wysyła plan zapytania do serwera, a driver działa po stronie serwera. Podział ról zostaje ten sam. Ktoś planuje, ktoś liczy partycje.`),
        known(
          'W dbt',
          `dbt nie wykonuje zapytań. Kompiluje modele do SQL i wysyła je do hurtowni, a liczy hurtownia. PySpark działa podobnie: Python opisuje zapytanie, a liczy je silnik Sparka na executorach.`,
          `Analogia kończy się w trzech miejscach. dbt nigdy nie dotyka wierszy, a PySpark czasem tak: wynik <code>collect()</code> wraca do Twojego procesu. Własne funkcje Pythona naprawdę wykonują się w Pythonie, na executorach. I dbt potrzebuje cudzego silnika, a PySpark przychodzi z własnym, więc po instalacji uruchomisz go lokalnie.`
        )
      ]
    },
    {
      id: 'wybor-narzedzia',
      title: 'Spark, pandas czy hurtownia',
      blocks: [
        p(`To nie jest ranking. O wyborze decydują trzy pytania: ile jest danych, gdzie leżą i czy wystarczy SQL. Trzy sytuacje pokazują, jak z nich korzystać.`),
        ...choose.cases.flatMap((c, i) => [
          h3(['Jednorazowa analiza małego pliku', 'Raport z danych, które są już w hurtowni', 'Duże pliki w storage i własny kod'][i]),
          p(c.setup),
          p(`<b>Punkt wyjścia: ${choose.options[c.correct]}.</b> ${c.why.replace(/^[^.]+\. /, '')}`),
          p(`<b>Zastrzeżenie.</b> ${c.scope}`)
        ]),
        h3('Reguła i jej cena'),
        p(`Mało danych i jedna maszyna: pandas. Dane w hurtowni i wystarcza SQL: hurtownia. Dużo plików w storage, własny kod albo streaming i machine learning na tych samych danych: Spark.`),
        p(`Spark daje więcej kontroli. Ceną jest to, że partycje, rozmiar klastra i strojenie stają się Twoim problemem. Samo „dużo danych” nie jest więc powodem, żeby po niego sięgać.`),
        deeper(
          'Gdzie ten podział się zaciera',
          `Spark ma pandas API on Spark: piszesz składnią pandas, a liczy klaster. Dane leżą wtedy na wielu maszynach, więc nie wszystko zachowuje się jak w zwykłym pandas.`,
          `W drugą stronę: Databricks ma SQL warehouses, czyli zasób obliczeniowy do zapytań SQL, w którym działa Photon. Snowflake obsługuje z kolei tabele Iceberg, których pliki leżą w zewnętrznym storage.`,
          `Dlatego pytanie coraz rzadziej brzmi „Spark czy hurtownia”, a coraz częściej „który silnik do którego zadania”.`
        ),
        p(`Cały model w trzech zdaniach: Spark to ta sama idea co hurtownia, tylko z odsłoniętą maszynerią. Driver planuje, executory wykonują taski, jeden task na partycję. Pilnujesz więc tego, co hurtownia ukrywa: liczby partycji, rozmiaru executorów i tego, co ściągasz do drivera.`)
      ]
    }
  ],
  keyPoints: [
    `<b>Granicą pandas jest pamięć jednej maszyny.</b> W zwykłym użyciu wczytuje cały zbiór do pamięci jednego procesu. Liczenie w kawałkach zdejmuje tę granicę, ale ktoś musi kawałki rozdać i uzgodnić ich wyniki.`,
    `<b>Apache Spark to silnik obliczeń rozproszonych, a nie magazyn danych.</b> Czyta pliki z Twojego storage i tam zapisuje wyniki. Ten sam silnik obsługuje SQL, DataFrame'y, streaming i machine learning.`,
    `<b>Cztery słowa modelu.</b> Partycja to kawałek danych. Task to przeliczenie jednej partycji. Executor wykonuje taski. Driver układa plan i rozdaje taski.`,
    `<b>Równoległość ograniczają dwie liczby naraz.</b> W etapie tasków jest tyle, ile partycji. Naraz działa ich najwyżej tyle, ile jest wolnych rdzeni, i nigdy więcej, niż jest tasków. Grupowanie i join często dokładają kolejny etap z shuffle'em, ale nie zawsze.`,
    `<b>Awarię Spark obsługuje na poziomie taska.</b> Nieudany task jest ponawiany, a utracona partycja liczona od nowa. W Apache Spark job przerywa domyślnie czwarta z rzędu porażka tego samego taska.`,
    `<b>Driver ma ograniczoną pamięć.</b> <code>collect()</code> i <code>toPandas()</code> ściągają do niego cały wynik. Duży wynik zapisuj do storage, a do podglądu używaj <code>take(n)</code> albo <code>show()</code>.`,
    `<b>DataFrame to tabela opisana kodem.</b> Jej wiersze leżą w partycjach na wielu maszynach. SQL i DataFrame wykonuje ten sam silnik, więc wybór między nimi to kwestia wygody.`,
    `<b>Silnik, API, platforma.</b> Apache Spark liczy. PySpark opisuje zapytanie w Pythonie. Databricks uruchamia Sparka za Ciebie i dokłada własne elementy. Wartość domyślna Apache Spark nie musi obowiązywać w Databricks ani na serverless. Tryb lokalny to jeden proces z wątkami, bez executorów.`,
    `<b>Narzędzie wybiera się od zadania.</b> Ile jest danych, gdzie leżą i czy wystarczy SQL. Mało danych: pandas. Dane w hurtowni i SQL: hurtownia. Pliki w storage, własny kod, streaming albo ML: Spark.`
  ],
  glossary: [
    { term: 'Apache Spark', def: 'Silnik open source do przetwarzania danych na wielu maszynach naraz. Planuje zapytanie i wykonuje je na driverze i executorach. Nie przechowuje danych.' },
    { term: 'Databricks', def: 'Komercyjna platforma zbudowana na Apache Spark. Uruchamia klastry za użytkownika i dokłada własne elementy, między innymi notebooki, joby i silnik Photon.' },
    { term: 'DataFrame', def: 'Tabela z nazwanymi kolumnami i typami, opisana kodem. W Sparku jej wiersze leżą w partycjach na wielu maszynach.' },
    { term: 'Driver', def: 'Proces z Twoim programem. Układa plan, dzieli go na taski, rozdaje je executorom i odbiera wyniki.' },
    { term: 'Dynamiczna alokacja', def: 'Ustawienie, przy którym Spark dokłada executory, gdy taski czekają w kolejce, i usuwa bezczynne. W Apache Spark domyślnie wyłączone.' },
    { term: 'Etap (stage)', def: 'Część zapytania, którą da się policzyć bez przegrupowania danych między partycjami. W ramach etapu jeden task liczy jedną partycję.' },
    { term: 'Executor', def: 'Proces roboczy na maszynie klastra. Wykonuje taski: czyta dane i liczy.' },
    { term: 'Job', def: 'Uruchomione obliczenie złożone z tasków, na przykład zapis wyniku zapytania.' },
    { term: 'JVM', def: 'Maszyna wirtualna Javy: środowisko, w którym działają procesy silnika Sparka. Kod w Pythonie steruje nimi z zewnątrz.' },
    { term: 'Menedżer klastra (cluster manager)', def: 'Usługa, która przydziela aplikacjom maszyny i zasoby. Spark działa z Kubernetes, z Hadoop YARN i z własnym trybem Standalone.' },
    { term: 'pandas API on Spark', def: 'API w stylu pandas, które wykonuje się na silniku Sparka. Dane leżą na wielu maszynach, więc nie wszystko działa jak w zwykłym pandas.' },
    { term: 'Partycja (partition)', def: 'Kawałek danych, który Spark przetwarza jednym taskiem. To nie to samo co partycja tabeli w hurtowni.' },
    { term: 'Photon', def: 'Własny silnik zapytań Databricks, zgodny z API Sparka.' },
    { term: 'Przetwarzanie rozproszone', def: 'Liczenie na wielu maszynach naraz: każda dostaje swoje kawałki danych, a silnik rozdaje pracę, zbiera wyniki i powtarza to, co przepadło.' },
    { term: 'PySpark', def: 'API Sparka w Pythonie. Python opisuje zapytanie, a liczy je silnik.' },
    { term: 'Shuffle', def: 'Przegrupowanie danych między partycjami, na przykład po to, żeby wiersze z tym samym kluczem trafiły w jedno miejsce. Wyznacza granicę między etapami.' },
    { term: 'Spark Connect', def: 'Tryb, w którym Twój program jest klientem i wysyła plan zapytania do serwera, a driver działa po stronie serwera. Tylko to API udostępnia serverless w Databricks.' },
    { term: 'SQL warehouse', def: 'Zasób obliczeniowy Databricks do zapytań SQL.' },
    { term: 'Task', def: 'Najmniejsza jednostka pracy w Sparku: przeliczenie jednej partycji. Domyślnie zajmuje jeden rdzeń.' },
    { term: 'Tryb lokalny (local[N])', def: 'Cały Spark w jednym procesie na Twojej maszynie, z N wątkami roboczymi. Nie ma osobnych executorów ani sieci.' },
    { term: 'UDF', def: 'User-defined function: własna funkcja, na przykład w Pythonie. Dla funkcji Pythona executory uruchamiają osobne procesy Pythona.' },
    { term: 'Virtual warehouse', def: 'Klaster obliczeniowy w Snowflake, który wykonuje zapytania SQL. Wybierasz tylko jego rozmiar.' }
  ],
  misconceptions: [
    { myth: 'Liczba partycji to liczba tasków działających jednocześnie.', fact: 'Partycje wyznaczają liczbę tasków w etapie. Naraz działa ich najwyżej tyle, ile jest wolnych rdzeni.' },
    { myth: 'Więcej executorów zawsze przyspiesza zapytanie.', fact: 'Gdy tasków jest mniej niż rdzeni, dodatkowe rdzenie stoją bez pracy. Wtedy ograniczeniem są partycje.' },
    { myth: 'Driver nigdy nie przetwarza danych.', fact: 'Zebrane wyniki trafiają właśnie do niego. W Apache Spark driver przygotowuje też małą tabelę, którą rozsyła executorom przy joinie. W lokalnym teście (PySpark 4.0.1 i 4.3.0, <code>local[3]</code>) bardzo małe zapytanie na wartościach wpisanych wprost w SQL policzył sam, bez uruchamiania joba.' },
    { myth: 'local[3] to trzy executory.', fact: 'To jeden proces z trzema wątkami roboczymi. Osobnych executorów ani sieci w trybie lokalnym nie ma.' },
    { myth: 'Spark i Databricks to to samo, a PySpark to osobny silnik napisany w Pythonie.', fact: 'Spark to silnik, PySpark to jego API w Pythonie, a Databricks to platforma zbudowana na Sparku, z własnymi wartościami domyślnymi i funkcjami.' },
    { myth: 'W PySparku dane liczy Python.', fact: 'Operacje na DataFrame wykonuje silnik w JVM. W Pythonie na executorach wykonują się tylko własne funkcje Pythona, na przykład UDF.' },
    { myth: 'Spark przechowuje dane tak jak hurtownia.', fact: 'Spark to silnik obliczeń. Dane leżą w plikach w Twoim storage, a za ich format odpowiadasz Ty.' },
    { myth: 'Partycja w Sparku to partycja tabeli.', fact: 'Partycja w Sparku to kawałek danych w trakcie obliczeń. Partycja tabeli to podział danych na dysku.' },
    { myth: 'Przy czytaniu plików partycja nigdy nie przekroczy 128 MB i tyle też zajmie w pamięci.', fact: '128 MB to domyślny limit bajtów pakowanych do partycji przy planowaniu odczytu plików. Nie ogranicza partycji w ogóle ani zużycia pamięci.' },
    { myth: 'Każdy join i każde grupowanie oznacza shuffle.', fact: 'Zwykle tak, ale nie zawsze. Mała tabela może zostać rozesłana do executorów w całości, a dane bywają już podzielone po kluczu.' },
    { myth: 'Awaria executora kończy zapytanie.', fact: 'Zwykle je spowalnia. Taski są ponawiane, a utracone partycje liczone od nowa. W Apache Spark job przerywa domyślnie dopiero czwarta z rzędu porażka tego samego taska.' },
    { myth: 'DataFrame w Sparku działa jak DataFrame w pandas.', fact: 'Nazwa jest ta sama, obiekt inny. Wiersze leżą na wielu maszynach, nie ma indeksu jak w pandas, a <code>toPandas()</code> ściąga wszystko do drivera.' },
    { myth: 'Hurtownia nie jest rozproszona, więc Spark jest z definicji szybszy.', fact: 'Snowflake też liczy zapytania na klastrze, tylko go nie pokazuje. Przeniesienie danych do Sparka to drugi system do utrzymania, więc potrzebny jest konkretny powód: własny kod, streaming albo otwarty format w Twoim storage.' },
    { myth: 'Dużo danych, więc Spark.', fact: 'Kilkaset gigabajtów ustrukturyzowanych danych i transformacje w SQL to zwykłe zadanie dla hurtowni. Najpierw pytania: ile jest danych, gdzie leżą i czy wystarczy SQL.' }
  ],
  sourcesNote: 'Fakty pochodzą z oficjalnej dokumentacji i są spisane w docs/verified-facts.md, w sekcji „Lekcja 00”. Strony Apache Spark i PySpark były w dniu sprawdzenia dokumentacją wersji 4.3.0, a strona pandas wersji 3.1.1. Strony Databricks i Snowflake nie mają numeru wersji, więc obowiązuje data sprawdzenia. Dwa wyniki lokalnych testów pochodzą z labs/interview_bank/spark_checks.py (PySpark 4.0.1 i 4.3.0, local[3]).',
  sources: [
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
    { label: 'Databricks: PySpark', url: 'https://docs.databricks.com/aws/en/pyspark/' },
    { label: 'Databricks: Apache Spark overview', url: 'https://docs.databricks.com/aws/en/spark/' },
    { label: 'Databricks: Photon', url: 'https://docs.databricks.com/aws/en/compute/photon' },
    { label: 'Databricks: SQL warehouses', url: 'https://docs.databricks.com/aws/en/compute/sql-warehouse/' },
    { label: 'Databricks: Serverless limitations', url: 'https://docs.databricks.com/aws/en/compute/serverless/limitations' },
    { label: 'pandas: Scaling to large datasets', url: 'https://pandas.pydata.org/docs/user_guide/scale.html' },
    { label: 'Snowflake: Key concepts and architecture', url: 'https://docs.snowflake.com/en/user-guide/intro-key-concepts' },
    { label: 'Snowflake: Overview of warehouses', url: 'https://docs.snowflake.com/en/user-guide/warehouses-overview' }
  ]
};
