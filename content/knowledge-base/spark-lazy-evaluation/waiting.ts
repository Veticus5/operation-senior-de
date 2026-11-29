import { deeper, figure, h3, known, list, p, plan, python, sql, table } from '../blocks';
import type { KbSection } from '../types';
import { ENV, activeSubs, big, lab, part, perPublisher, subs, subsCells, subsColumns } from './example';

/** Części 1–3: dlaczego Spark czeka, jak nazywają się elementy tego pomysłu i czego Spark mimo wszystko nie odkłada. */

/** Wydruk show() z labu lazy_lab.py (uruchomienie kontrolne 2026-11-29). Kolejność wierszy nie jest gwarantowana. */
const SHOW_OUTPUT = `+------------+----+-----+
|publisher_id|subs|  mrr|
+------------+----+-----+
|           B|   2|14.98|
|           C|   2|14.98|
|           A|   2|14.98|
+------------+----+-----+`;

const idle = big.columns - big.needed;

export const waiting: KbSection[] = [
  {
    id: 'linijka-po-linijce',
    title: 'Co ma się stać po każdej linijce',
    blocks: [
      p(`Najpierw dwa zdania o samym Sparku, bo więcej na razie nie trzeba. Spark to silnik, który liczy zapytania na danych zbyt dużych dla jednej maszyny: dzieli pracę między wiele maszyn. Z Pythona steruje się nim przez bibliotekę PySpark, a podstawowym obiektem jest <b>DataFrame</b>, czyli tabela z nazwanymi kolumnami. Kod wygląda bardzo podobnie do pandas.`),
      p(`Ten rozdział jest o jednej, zaskakującej własności tego obiektu. Najłatwiej ją zobaczyć na małym przykładzie.`),
      h3('Mała tabela i proste pytanie'),
      p(`Mamy plik Parquet z subskrypcjami: ${subs.length} wierszy i ${subsColumns.length} kolumny.`),
      table(subsColumns, subsCells(), 'Plik subs.parquet. To te same wiersze, na których działają laby tego tematu.'),
      p(`Pytanie biznesowe: ile aktywnych subskrypcji ma każdy wydawca i jaki przychód miesięczny z nich wynika? W SQL to jedno zapytanie.`),
      sql(`SELECT publisher_id,\n       COUNT(*) AS subs,\n       SUM(price) AS mrr\nFROM subs\nWHERE status = 'active'\nGROUP BY publisher_id;`),
      p(`W PySparku to samo pisze się krok po kroku, tak jak w pandas.`),
      python(`subs = spark.read.parquet(path)\nactive = subs.filter(\n    col("status") == "active"\n)\nper_pub = (\n    active.groupBy("publisher_id")\n    .agg(\n        count("*").alias("subs"),\n        sum("price").alias("mrr"),\n    )\n)`),
      list(
        `<code>spark.read.parquet(path)</code> wskazuje plik. To odpowiednik <code>FROM</code>.`,
        `<code>filter</code> zostawia aktywne subskrypcje. To <code>WHERE</code>.`,
        `<code>groupBy(...).agg(...)</code> grupuje po wydawcy, liczy wiersze i sumuje ceny. To <code>GROUP BY</code> z <code>COUNT</code> i <code>SUM</code>.`,
        `<code>col</code>, <code>count</code> i <code>sum</code> to funkcje z modułu <code>pyspark.sql.functions</code>. Budują wyrażenia na kolumnach, tak jak nazwy kolumn i funkcje w SQL.`
      ),
      table(
        ['publisher_id', 'subs', 'mrr'],
        perPublisher.map(r => [r.publisher, String(r.subs), r.mrr]),
        `Wynik zapytania, policzony z ${subs.length} wierszy tabeli wyżej: ${activeSubs.length} subskrypcji jest aktywnych.`
      ),
      p(`Wynik nie jest tu ważny. Ważne jest pytanie, od którego zależy cały rozdział: <b>co ma się stać po każdej z tych linijek kodu?</b>`),
      h3('Jak zrobiłby to pandas'),
      p(`W pandas odpowiedź jest oczywista: każda linijka wykonuje się od razu. <code>pd.read_parquet</code> wczytuje cały plik do pamięci. Filtr tworzy w pamięci nową, mniejszą tabelę. <code>groupby</code> liczy wynik. Po każdej linijce masz w ręku gotowe dane i możesz na nie spojrzeć.`),
      p(`Na ${subs.length} wierszach to bez znaczenia. Powiększmy więc tabelę do rozmiarów, dla których sięga się po Sparka: ${big.rows} wierszy i ${big.columns} kolumn. Do wyniku nadal potrzebne są tylko ${big.needed}: <code>publisher_id</code>, <code>status</code> i <code>price</code>.`),
      p(`Wykonanie linijka po linijce wygląda teraz źle. Pierwsza linijka wczytuje ${big.rows} wierszy ze wszystkimi ${big.columns} kolumnami, choć ${idle} z nich nikt nie użyje. Druga filtruje i odkłada wynik pośredni, też z ${big.columns} kolumnami. Dopiero trzecia agreguje dwie kolumny. Prawie cała praca poszła na dane, które nie trafią do wyniku.`),
      h3('Jak robi to hurtownia'),
      p(`W SQL nikt by tak tego nie policzył. Gdy wysyłasz zapytanie do Snowflake, optymalizator widzi je w całości. Wie, że potrzebujesz ${big.needed} kolumn z ${big.columns} i tylko aktywnych wierszy, więc czyta tyle, ile musi. Ty mówisz, <b>co</b> chcesz dostać, a silnik decyduje, <b>jak</b> to policzyć.`),
      p(`Spark chce dać to samo w Pythonie. Kłopot w tym, że Python podaje mu zapytanie po kawałku. Po linijce z <code>filter</code> Spark nie wie, czy będzie jeszcze <code>groupBy</code>. Po <code>groupBy</code> nie wie, czy to już koniec.`),
      h3('Intuicja: lista zakupów'),
      p(`Ktoś dyktuje Ci zakupy: „kup mleko”, „i chleb”, „a mleko tylko wtedy, gdy będzie bez laktozy”. Możesz biec do sklepu po każdym zdaniu. Zrobisz trzy kursy, a pierwszy okaże się niepotrzebny.`),
      p(`Możesz też zapisywać wszystko na kartce i ruszyć dopiero wtedy, gdy usłyszysz „to wszystko, jedź”. Masz wtedy całą listę. Skreślasz to, co zbędne, i planujesz jedną trasę.`),
      p(`Spark wybiera kartkę. Każda linijka tylko dopisuje krok do planu i żaden wiersz nie jest przetwarzany. Dopiero gdy poprosisz o wynik, na przykład przez <code>per_pub.show()</code>, Spark ma w ręku całe zapytanie. Upraszcza je, tak jak zrobiłby to silnik SQL, i wykonuje.`),
      figure(`Ilustracja. To samo zapytanie na dużej tabeli wykonane na dwa sposoby. Wyróżnione kroki czytają albo niosą wszystkie ${big.columns} kolumn. To schemat proporcji, nie pomiar.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Linijka po linijce, jak pandas',
            steps: [
              { name: 'read', where: `wszystkie wiersze, ${big.columns} kolumn`, hot: true },
              { name: 'filter', where: `wynik pośredni, ${big.columns} kolumn`, hot: true },
              { name: 'groupBy', where: '2 kolumny', hot: false }
            ]
          },
          {
            label: 'Najpierw cały plan, jak Spark',
            steps: [
              { name: 'Zapis planu', where: 'trzy linijki, zero wierszy', hot: false },
              { name: 'Uproszczenie', where: 'gdy poprosisz o wynik', hot: false },
              { name: 'Jedno przejście', where: `${big.needed} kolumny z ${big.columns}`, hot: false }
            ]
          }
        ]
      }),
      p(`Trzy kolumny z ${big.columns} da się przeczytać dlatego, że Parquet jest formatem kolumnowym: wartości każdej kolumny są zapisane osobno, więc pozostałych ${idle} nie trzeba ruszać. Wraca to w części ${part('plan-po-optymalizacji')}.`),
      known(
        'W Snowflake i w pandas',
        `To, co Spark robi z kodem Pythona, Snowflake robi z każdym zapytaniem: najpierw kompiluje je i optymalizuje jako całość, a dopiero potem wykonuje. Dlatego <code>EXPLAIN</code> potrafi pokazać plan bez uruchamiania warehouse'u.`,
        `Analogia kończy się na tym, kiedy silnik dostaje całość. W SQL całe zapytanie przychodzi naraz. W PySparku budujesz je po kawałku, w wielu linijkach i zmiennych, więc Spark musi czekać na sygnał, że to już wszystko. Z pandas łączy PySparka tylko wygląd kodu: pandas liczy od razu, linijka po linijce.`
      )
    ]
  },
  {
    id: 'transformacje-akcje',
    title: 'Transformacje, akcje i lazy evaluation',
    blocks: [
      p(`Pomysł z kartką ma w Sparku trzy nazwy.`),
      list(
        `Operacja, która tylko dopisuje krok do planu i zwraca nowy DataFrame, to <b>transformacja</b>. To zdania „kup mleko” i „kup chleb”.`,
        `Operacja, która żąda wyniku, to <b>akcja</b>. To zdanie „jedź”.`,
        `Sama strategia odkładania pracy do akcji nazywa się <b>lazy evaluation</b>, czyli leniwe wykonanie.`
      ),
      p(`Z tego wynika rzecz, którą najtrudniej przyjąć po latach z pandas. DataFrame w Sparku nie jest pojemnikiem z danymi. To plan: opis tego, skąd wziąć dane i co z nimi zrobić. Bardziej przepis niż gotowe danie.`),
      p(`Zmienna <code>active</code> z naszego przykładu nie trzyma ${activeSubs.length} aktywnych subskrypcji. Trzyma zdanie „weź plik i zostaw wiersze ze statusem active”.`),
      h3('Jak rozpoznać, co jest czym'),
      table(
        ['Operacje', 'Rodzaj', 'Co oddają'],
        [
          ['<code>filter</code>, <code>select</code>, <code>withColumn</code>, <code>groupBy</code> z agregacją, <code>orderBy</code>, <code>join</code>', '<b>transformacje</b>', 'Nowy DataFrame, czyli dłuższy plan'],
          ['<code>show</code>, <code>count</code>, <code>collect</code>, <code>take</code>, <code>toPandas</code>', '<b>akcje</b>', 'Wynik w Pythonie: wydruk, liczbę albo wiersze'],
          ['<code>write.saveAsTable</code> i inne zapisy', '<b>akcje</b>', 'Dane zapisane poza planem: tabelę albo pliki']
        ],
        'Najczęstsze operacje. Lista nie jest pełna.'
      ),
      p(`Praktyczna reguła: jeśli operacja oddaje kolejny DataFrame, to transformacja. Jeśli oddaje coś, co wychodzi poza plan (liczbę, listę wierszy, wydruk, plik), to akcja.`),
      p(`Trzy operacje łatwo źle zaklasyfikować.`),
      list(
        `<code>orderBy</code> jest transformacją, choć sortowanie dużej tabeli jest kosztowne. Koszt pojawi się dopiero przy akcji.`,
        `<code>groupBy(...).count()</code> to transformacja: oddaje DataFrame z liczbą wierszy w każdej grupie. <code>count()</code> wywołane wprost na DataFrame to akcja: oddaje jedną liczbę.`,
        `<code>cache()</code> nie jest akcją. To leniwy znacznik, o którym jest część ${part('cache')}.`
      ),
      h3('Cały przykład, linijka po linijce'),
      p(`Dopiszmy do przykładu dwie linijki i przejdźmy całość.`),
      python(`per_pub.cache()\nper_pub.show()`),
      list(
        `<code>read.parquet</code> nie przetwarza wierszy, ale nie jest całkiem bezczynne. Wyjaśnia to następna część.`,
        `<code>filter</code> oraz <code>groupBy</code> z <code>agg</code> to transformacje. Druga brzmi jak liczenie, ale nadal tylko dopisuje krok.`,
        `<code>cache()</code> zaznacza, co zapamiętać. Niczego nie uruchamia.`,
        `<code>show()</code> to akcja. Dopiero tu Spark optymalizuje cały plan i czyta wiersze. Przy okazji wypełnia cache.`
      ),
      plan(SHOW_OUTPUT, 'Wydruk show() z labu lazy_lab.py'),
      p(`To te same trzy wiersze co w tabeli z części ${part('linijka-po-linijce')}, tylko w innej kolejności. Bez <code>orderBy</code> Spark nie obiecuje żadnej kolejności wierszy.`),
      p(`Różnicę między definicją a akcją widać nawet na zegarku. W lokalnym teście na tym pliku (${ENV}) zdefiniowanie <code>filter</code> i <code>groupBy</code> trwało 0,24 s, a jedno <code>show()</code> 1,32 s. Czasy zależą od maszyny. Ważny jest kierunek: definicja to tylko zbudowanie i sprawdzenie planu, więc jej czas nie zależy od liczby wierszy.`),
      h3('A jeśli piszę w SQL?'),
      p(`Spark przyjmuje też zwykły SQL, przez <code>spark.sql(...)</code>. Zasada jest ta sama: zapytanie <code>SELECT</code> oddaje DataFrame i nic nie liczy, dopóki nie wywołasz akcji.`),
      python(`top = spark.sql("""\n    SELECT publisher_id, SUM(price) AS mrr\n    FROM subs\n    WHERE status = 'active'\n    GROUP BY publisher_id\n""")\ntop.show()`),
      p(`Przykład zakłada, że <code>subs</code> jest tabelą znaną Sparkowi. Inaczej zachowują się polecenia, które coś zmieniają, na przykład <code>INSERT</code> albo <code>CREATE TABLE</code>: według dokumentacji Apache Spark wykonują się od razu.`),
      known(
        'W dbt',
        `Model dbt to <code>SELECT</code>, który sam niczego nie liczy. Pracę uruchamia dopiero <code>dbt run</code>. Pośrednie DataFrame'y, takie jak <code>active</code>, zachowują się jak modele <code>ephemeral</code>: nie powstają w bazie, a ich kod jest wklejany jako CTE do zapytania, które z nich korzysta. To łańcuch CTE, tylko budowany w Pythonie.`,
        `Analogia kończy się w dwóch miejscach. Model żyje w projekcie i każdy może z niego skorzystać, a DataFrame istnieje tylko w Twojej sesji. I <code>cache()</code> nie jest odpowiednikiem <code>materialized='table'</code>. Trwały odpowiednik tabeli to zapis, na przykład <code>saveAsTable</code>.`
      )
    ]
  },
  {
    id: 'przed-akcja',
    title: 'Czego Spark nie odkłada: schemat',
    blocks: [
      p(`Skoro przed akcją żaden wiersz nie jest przetwarzany, to czy Spark w ogóle zagląda do pliku, zanim powiesz „jedź”? Zagląda, i ma dobry powód.`),
      p(`Zrób literówkę w nazwie kolumny.`),
      python(`subs.filter(col("statu") == "active")`),
      p(`Kiedy chcesz się o tym dowiedzieć? Od razu, przy tej linijce. Nie po godzinie, gdy nocne przetwarzanie dojdzie do akcji. Żeby zgłosić błąd od razu, Spark musi wiedzieć, jakie kolumny ma plik. Potrzebuje <b>schematu</b>, czyli listy kolumn i ich typów.`),
      p(`Wróćmy do kartki z zakupami. Zanim zapiszesz „kup mleko bez laktozy”, warto wiedzieć, czy ten sklep w ogóle ma nabiał. Sprawdzenie asortymentu to jeszcze nie zakupy: niczego nie wkładasz do koszyka.`),
      p(`Skąd Spark bierze schemat, zależy od źródła. Plik Parquet ma na końcu opis swojej zawartości, więc przy odczycie ze ścieżki Spark zagląda do niego od razu. To odczyt opisu danych, a nie wierszy.`),
      h3('Jak to sprawdzić: liczymy joby'),
      p(`Da się to policzyć. Porcja pracy, którą Spark faktycznie wysyła do wykonania, nazywa się <b>job</b>. Każdy job widać potem w Spark UI, czyli na stronie diagnostycznej aplikacji. Licząc joby, liczymy więc momenty, w których Spark naprawdę coś robił. W lokalnym teście (${ENV}) wyszło tak:`),
      table(['Co definiujesz', 'Joby już przy definicji'], lab.definitionJobs, 'Lokalny test: jeden mały plik, jedna maszyna. Liczby pokazują mechanizm i nie są regułą.'),
      list(
        `<b>Parquet.</b> Job pojawia się tylko wtedy, gdy Spark musi sam zajrzeć do pliku po schemat. Gdy podasz schemat w kodzie albo czytasz tabelę, której schemat jest zapisany w katalogu, czyli w rejestrze tabel, jobów jest zero.`,
        `<b>CSV.</b> Plik CSV nie ma opisu typów. Z opcją <code>inferSchema</code> Spark zgaduje je z danych, więc musi dane przeczytać. Stąd drugi job. Tutaj przed akcją czytane są już wiersze.`,
        `<b>pivot.</b> To transformacja, która liczy od razu. <code>pivot</code> zamienia wartości kolumny na osobne kolumny wyniku. Bez listy wartości Spark musi najpierw sprawdzić, jakie wartości są w danych, bo od nich zależy schemat wyniku.`
      ),
      p(`Zdanie „przed akcją Spark niczego nie czyta” jest więc za mocne. Zdanie, które się broni: zwykłe transformacje nie przetwarzają wierszy przed akcją, ale schemat Spark potrafi ustalić wcześniej, a czasem musi w tym celu przeczytać dane.`),
      p(`Wniosek praktyczny: w potokach produkcyjnych podawaj schemat jawnie albo czytaj tabelę z katalogu. Unikasz wtedy pracy, o którą nie prosiłeś, i niespodzianek, gdy zgadnięty typ okaże się inny niż wczoraj.`),
      known(
        'W Snowflake',
        `W Snowflake literówkę w nazwie kolumny też dostajesz od razu, zanim warehouse cokolwiek przeczyta. Zapytanie jest najpierw kompilowane, a nazwy są sprawdzane w metadanych tabeli.`,
        `Analogia kończy się na tym, gdzie leży schemat. W Snowflake zawsze jest w usłudze. Spark, który czyta samą ścieżkę do pliku, nie ma żadnego katalogu, więc po schemat musi sięgnąć do pliku. Gdy czytasz tabelę z katalogu albo podajesz schemat w kodzie, tej wizyty nie ma.`
      ),
      deeper(
        'CSV i pivot w dokumentacji',
        `O opcji <code>inferSchema</code> dokumentacja Apache Spark mówi, że wymaga dodatkowego przejścia po danych („requires one extra pass over the data”).`,
        `O <code>pivot</code> bez listy wartości mówi, że Spark od razu liczy wartości unikalne, żeby ustalić schemat wyniku („will eagerly compute the distinct values”), i radzi podać listę, żeby tego uniknąć.`
      ),
      deeper(
        'Zakres: Spark Classic',
        `Wszystko w tej części dotyczy klasycznego PySparka, nazywanego Spark Classic. W wariancie Spark Connect, którego używa między innymi serverless w Databricks, sprawdzenie nazw kolumn jest odłożone. Opisuje to część ${part('bledy')}.`
      )
    ]
  }
];
