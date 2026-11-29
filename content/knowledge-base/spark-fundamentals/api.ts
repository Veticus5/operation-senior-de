import { deeper, figure, h3, known, list, p, python, sql, steps, table, tables, warn } from '../blocks';
import type { KbSection } from '../types';
import { dailyRevenue, part, scenarios } from './example';

/** Części 7, 9 i 10: DataFrame, trzy warstwy (API, silnik, miejsce uruchomienia) i wybór narzędzia. */

const places = [
  { label: 'Laptop', name: 'Tryb lokalny' },
  { label: 'Własny klaster', name: 'Kubernetes, YARN albo Spark Standalone' },
  { label: 'Databricks', name: 'Databricks' }
];

export const api: KbSection[] = [
  {
    id: 'dataframe',
    title: 'DataFrame: tabela opisana kodem',
    blocks: [
      p(`Znasz już całe biuro. Zostaje pytanie praktyczne: jak składa się w nim zlecenie? Tasków nie piszesz ręcznie i nie wskazujesz partycji. Mówisz, jaką tabelę chcesz dostać, a resztę układa driver.`),
      p(`Służy do tego <b>DataFrame</b>: tabela z nazwanymi kolumnami i typami, opisana kodem. Oto dzienny przychód z części ${part('jedna-maszyna')}, tym razem w PySparku, czyli w Pythonie.`),
      python(`orders = spark.read.parquet(orders_path)\npaid = orders.filter(\n    orders.status == "paid"\n)\ndaily = paid.groupBy("day").sum("amount")\ndaily.write.parquet(daily_path)`, 'Dzienny przychód w PySparku'),
      p(`A tak wygląda to samo zapytanie w SQL:`),
      sql(`CREATE TABLE daily_revenue AS\nSELECT day, SUM(amount)\nFROM orders\nWHERE status = 'paid'\nGROUP BY day;`),
      p(`Kod w Pythonie ma cztery instrukcje. Czytaj je od góry. Przy każdej zobaczysz, co wiesz o niej z poprzednich części.`),
      steps(
        `<b>Odczyt</b>, w SQL <code>FROM orders</code>. Wskazujesz katalog plików Parquet. <code>orders_path</code> to ścieżka w storage, a jej postać zależy od miejsca uruchomienia.`,
        `<b>Filtr</b>, w SQL <code>WHERE</code>. Powstaje nowy DataFrame z warunkiem. Poprzedniego nie zmieniasz. Każda operacja zwraca kolejny DataFrame, podobnie jak kolejne CTE w zapytaniu. Filtr da się policzyć na każdej partycji osobno.`,
        `<b>Grupowanie i suma</b>, w SQL <code>GROUP BY</code>. Żeby wiersze z tym samym dniem się spotkały, Spark zwykle potrzebuje shuffle'u z części ${part('etapy-shuffle')}. Decyduje o tym sam. Ty podajesz tylko klucz.`,
        `<b>Zapis</b>, w SQL <code>CREATE TABLE … AS</code>. Driver zamienia całość na plan, etapy i taski, a executory czytają partycje, liczą i zapisują pliki wyniku.`
      ),
      p(`Skąd się wzięła zmienna <code>spark</code>? To sesja, czyli Twoje połączenie z silnikiem. W notebooku dostajesz ją gotową, a we własnym programie tworzysz na początku.`),
      tables(`Wynik zapisu dla 12 zamówień z części ${part('jedna-maszyna')}. Dane wymyślone.`, {
        name: 'daily_revenue',
        key: ['day'],
        columns: ['day', 'sum(amount)'],
        rows: dailyRevenue.map(d => [d.day, String(d.total)])
      }),
      h3('DataFrame to opis, a nie dane'),
      p(`Najważniejsza różnica względem pandas kryje się w pierwszej linii. Zmienna <code>orders</code> nie zawiera zamówień wczytanych do pamięci Twojego programu. Zawiera opis: skąd wziąć wiersze i jakie mają kolumny. Kolejne linie dopisują do tego opisu następne kroki.`),
      p(`Liczenie wierszy rusza dopiero przy zapisie, w czwartej linii, a nie przy trzech wcześniejszych. To osobny temat, lazy evaluation, i ma własny rozdział.`),
      h3('SQL czy DataFrame'),
      p(`Zapytanie możesz też przekazać Sparkowi jako SQL, przez <code>spark.sql("SELECT …")</code>. Oba zapisy wykonuje ten sam silnik, niezależnie od języka. Wybór między nimi to więc zwykle kwestia wygody i tego, co czytelniejsze dla zespołu.`),
      deeper(
        'Trzy zastrzeżenia do tej części',
        `„Dopiero przy zapisie” dotyczy przetwarzania wierszy. Żeby poznać nazwy i typy kolumn, Spark potrafi zajrzeć do metadanych plików od razu.`,
        `Ten sam silnik dla SQL i DataFrame'ów to zdanie z dokumentacji. Nie jest to obietnica identycznego planu w każdym przypadku. Shuffle przy grupowaniu też nie jest pewny: nie jest potrzebny, gdy dane są już podzielone po kluczu.`,
        `Dokumentacja nazywa DataFrame rozproszonym zbiorem danych zorganizowanym w nazwane kolumny. Chodzi o to, co powstanie po wykonaniu. Zmienna w Twoim programie trzyma tylko opis. Źródłem nie muszą być pliki: DataFrame można zbudować także z tabel i z zewnętrznych baz danych.`
      ),
      known(
        'W pandas',
        `Nazwa jest ta sama, obiekt inny. W pandas dane leżą w pamięci Twojego procesu, a operacja wykonuje się od razu. W Sparku DataFrame opisuje dane, które leżą poza Twoim programem, a liczą je executory, partycja po partycji.`,
        `Analogia kończy się na dostępie do wierszy. Nie sięgniesz po wiersz numer 5: dane nie leżą u Ciebie i nie mają indeksu jak w pandas. Żeby zobaczyć wiersze, prosisz o nie przez <code>show()</code> albo <code>take(5)</code>.`
      ),
      known(
        'W dbt',
        `Model dbt to też opis tabeli, a nie dane: zapytanie <code>SELECT</code>, które coś policzy dopiero po uruchomieniu. Łańcuch DataFrame'ów przypomina łańcuch modeli albo CTE, z których każdy buduje na poprzednim.`,
        `Analogia kończy się na tym, gdzie żyje opis. Model dbt to plik w repozytorium, który trafia do hurtowni jako SQL. DataFrame to obiekt w działającym programie: możesz go przekazać do funkcji, zbudować w pętli albo połączyć z własnym kodem w Pythonie.`
      )
    ]
  },
  {
    id: 'spark-pyspark-databricks',
    title: 'Apache Spark, PySpark i Databricks: trzy warstwy',
    blocks: [
      p(`W ogłoszeniach i rozmowach te trzy nazwy padają zamiennie: „znam Sparka”, „piszę w PySparku”, „pracuję na Databricks”. Oznaczają jednak trzy różne warstwy. Najłatwiej to zobaczyć, gdy ten sam kod z poprzedniej części uruchomisz w trzech miejscach.`),
      figure(`Ilustracja. Ten sam kod w trzech miejscach: dwie górne warstwy zostają, zmienia się dolna. Schemat uproszczony: Databricks dokłada też własne elementy.`, {
        kind: 'stacks',
        columns: places.map(place => ({
          label: place.label,
          layers: [
            { name: 'Tym piszesz', text: 'PySpark' },
            { name: 'To liczy', text: 'Apache Spark' },
            { name: 'Tu to działa', text: place.name }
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
        `<b>Laptop, tryb lokalny.</b> Cały Spark działa w jednym procesie na Twojej maszynie, z wątkami zamiast executorów. Nadaje się do nauki, testów i małych danych.`,
        `<b>Własny klaster.</b> Maszyny przydziela menedżer klastra, czyli usługa taka jak Kubernetes albo YARN. Zespół sam je utrzymuje, dobiera wersję Sparka i konfigurację.`,
        `<b>Databricks.</b> Platforma zbudowana na Apache Spark. Uruchamia klastry za Ciebie i dokłada własne elementy, między innymi notebooki, harmonogram uruchomień i własny silnik zapytań zgodny z API Sparka. Ma osobny rozdział.`
      ),
      p(`Tryb lokalny zasługuje na jedno zdanie więcej, bo na nim będziesz się uczyć. Zasada „jeden task na partycję w ramach etapu” działa w nim tak samo. Nie ma jednak osobnych maszyn ani procesów executorów, więc części zachowań klastra tu nie zobaczysz: przesyłania danych między maszynami, utraty executora, ponawiania tasków.`),
      warn(
        'Platforma to nie sam silnik',
        `Kod PySpark w dużej mierze przenosi się z własnego klastra na Databricks, ale środowisko nie jest identyczne. Wartości domyślne i dostępne funkcje bywają inne niż w Apache Spark.`,
        `Dlatego przy każdej wartości domyślnej warto wiedzieć, czego dotyczy: Apache Spark, Databricks czy serverless, czyli wariantu Databricks, w którym nie konfigurujesz maszyn. W tym rozdziale wartości domyślne dotyczą Apache Spark.`
      ),
      h3('Czy to Python liczy dane'),
      p(`Zwykle nie. Operacje na DataFrame, takie jak <code>filter</code> czy <code>groupBy</code>, wykonuje silnik działający w JVM, czyli w maszynie wirtualnej Javy. Python tylko je opisuje. Driver i executory to procesy JVM.`),
      p(`To doprecyzowuje zdanie z części ${part('driver-executory')}, w której driver był „procesem z Twoim programem”. Dokładniej: Twój skrypt w Pythonie działa obok drivera i wydaje mu polecenia. Planuje i rozsyła taski driver.`),
      p(`Wyjątek to własne funkcje Pythona, na przykład UDF (user-defined function). Dla nich executory uruchamiają procesy Pythona i przekazują im dane.`),
      known(
        'W dbt',
        `dbt nie wykonuje zapytań. Kompiluje modele do SQL i wysyła je do hurtowni, a liczy hurtownia. PySpark działa podobnie: Python opisuje zapytanie, a liczy je silnik Sparka na executorach.`,
        `Analogia kończy się w trzech miejscach. dbt przy budowaniu modeli nie dotyka wierszy, a PySpark czasem tak: wynik <code>collect()</code> wraca do Twojego procesu. Własne funkcje Pythona naprawdę wykonują się w Pythonie, na executorach. I dbt potrzebuje cudzego silnika, a PySpark przychodzi z własnym: po instalacji, z Javą na maszynie, uruchomisz go lokalnie.`
      ),
      deeper(
        'Tryb lokalny dokładniej',
        `Ustawienie <code>local[4]</code> to cztery wątki robocze w jednym procesie Sparka, bez osobnych procesów executorów. <code>local[*]</code> bierze tyle wątków, ile maszyna ma rdzeni logicznych.`,
        `„Jeden proces” dotyczy silnika. Twój kod w Pythonie nadal działa w osobnym procesie Pythona, a odczyt ze zdalnego storage nadal idzie siecią.`,
        `Procesy Pythona na executorach, potrzebne własnym funkcjom Pythona, startują dopiero wtedy, gdy są potrzebne.`
      ),
      deeper(
        'Dwa sposoby połączenia Pythona z silnikiem',
        `W klasycznym PySparku Twój proces Pythona działa razem z driverem i steruje nim przez bibliotekę Py4J.`,
        `Drugi tryb to <b>Spark Connect</b>. Twój program jest w nim osobnym klientem: wysyła opis zapytania do serwera, a driver działa po stronie serwera. Wyniki wracają do klienta porcjami. Podział ról zostaje ten sam: ktoś planuje, ktoś liczy partycje. Serverless w Databricks udostępnia tylko ten tryb.`
      )
    ]
  },
  {
    id: 'wybor-narzedzia',
    title: 'Spark, pandas czy hurtownia',
    blocks: [
      p(`Skoro Spark potrafi tyle, czy warto przenosić na niego wszystko? Nie. To nie jest ranking narzędzi. O wyborze decydują trzy pytania: ile jest danych, gdzie leżą i czy wystarczy SQL. Trzy sytuacje pokazują, jak z nich korzystać.`),
      ...scenarios.flatMap(s => [h3(s.title), p(s.setup), p(`<b>Punkt wyjścia: ${s.pick}.</b> ${s.why}`), p(`<b>Zastrzeżenie.</b> ${s.scope}`)]),
      h3('Reguła i jej cena'),
      table(
        ['Sytuacja', 'Ile danych', 'Gdzie leżą', 'Czy wystarczy SQL', 'Punkt wyjścia'],
        [
          ['Mały plik od klienta', '300 MB', 'Plik u Ciebie', 'Bez znaczenia', '<b>pandas</b>'],
          ['Raport przychodu', '200 GB', 'W hurtowni', 'Tak', '<b>hurtownia</b>'],
          ['Logi w JSON', '2 TB dziennie', 'Pliki w storage', 'Nie, własny kod', '<b>Spark</b>']
        ],
        'Trzy sytuacje z tej części i trzy pytania, które rozstrzygają wybór. Przykłady wymyślone.'
      ),
      p(`Mało danych i jedna maszyna: pandas. Dane w hurtowni i wystarcza SQL: hurtownia. Dużo plików w storage, własny kod albo streaming i machine learning na tych samych danych: Spark.`),
      p(`Spark daje więcej kontroli. Ceną jest wszystko, co pokazał ten rozdział: partycje, rozmiar klastra, shuffle i pamięć drivera stają się Twoim problemem. Samo „dużo danych” nie jest więc powodem, żeby po niego sięgać.`),
      h3('Cały model w kilku zdaniach'),
      list(
        `Spark to ta sama idea co silnik obliczeniowy hurtowni, tylko z odsłoniętą maszynerią.`,
        `Driver planuje, executory wykonują taski, jeden task na partycję w ramach etapu.`,
        `Naraz działa najwyżej tyle tasków, ile jest rdzeni. Gdy wiersze muszą się spotkać, dochodzi shuffle i kolejny etap.`,
        `Nieudany task jest ponawiany. Wynik ściągnięty do drivera musi się w nim zmieścić.`,
        `Pilnujesz więc tego, co hurtownia ukrywa: liczby partycji, rozmiaru executorów, shuffle'i i tego, co ściągasz do drivera.`
      ),
      p(`Następny rozdział, „Transformations, Actions & Lazy Evaluation”, zaczyna się tam, gdzie ten się kończy: dlaczego Spark nie liczy niczego linia po linii i co z tego wynika.`),
      deeper(
        'Gdzie ten podział się zaciera',
        `Spark ma pandas API on Spark: piszesz składnią pandas, a liczy klaster. Dane leżą wtedy na wielu maszynach, więc nie wszystko zachowuje się jak w zwykłym pandas.`,
        `W drugą stronę: Databricks ma SQL warehouses, czyli zasób obliczeniowy do zapytań SQL, w którym działa Photon. Snowflake obsługuje z kolei tabele Iceberg, których pliki leżą w zewnętrznym storage.`,
        `Dlatego pytanie coraz rzadziej brzmi „Spark czy hurtownia”, a coraz częściej „który silnik do którego zadania”.`
      )
    ]
  }
];
