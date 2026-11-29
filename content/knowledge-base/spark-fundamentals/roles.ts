import { deeper, figure, h3, known, list, p, steps, table, warn } from '../blocks';
import type { KbSection } from '../types';
import { app, bigCluster, chunks, cluster, clusterCases, dailyRevenue, lab, paidCount, part, partialCount, partialSums } from './example';

/** Części 3–5: kto wykonuje pracę, ile pracy idzie naraz i jak kawałki się spotykają. */

const [waiting, allAtOnce, idle, oneExecutor] = clusterCases;
const perExecutor = app.partitions / app.executors;
const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const sums = (n: number) => `${n} ${plural(n, 'suma częściowa', 'sumy częściowe', 'sum częściowych')}`;

export const roles: KbSection[] = [
  {
    id: 'driver-executory',
    title: 'Kto wykonuje pracę: driver, executory, partycje, taski',
    blocks: [
      p(`Zacznijmy od najprostszego zlecenia dla biura: przeczytaj zamówienia, zostaw opłacone, zapisz wynik. Bez sumowania, sam filtr. Kto to liczy? Odpowiedź składa się z czterech pojęć. Poznajmy je po kolei, najpierw w biurze, potem w Sparku.`),
      h3('Teczka, czyli partycja'),
      p(`Zamówienia nie leżą na jednym stosie, tylko w teczkach w archiwum. Każdą teczkę da się przeliczyć osobno. W Sparku taki kawałek danych nazywa się <b>partycja</b> (partition). To te same kawałki co w części ${part('jedna-maszyna')}.`),
      p(`Kto tnie dane na partycje? Spark, przy odczycie. Dzieli pliki na partycje o ograniczonym rozmiarze, więc im więcej danych, tym więcej partycji. Ich liczbę można później zmienić.`),
      h3('„Przelicz tę teczkę”, czyli task'),
      p(`Polecenie dla jednej osoby brzmi: weź z archiwum tę jedną teczkę i zrób z nią to, co trzeba. W Sparku takie polecenie nazywa się <b>task</b>: przeliczenie jednej partycji. Cztery partycje to cztery taski.`),
      h3('Pokój z pracownikami, czyli executor'),
      p(`Pracownicy siedzą w pokojach. Pokój dostaje polecenia, a jego pracownicy sami idą do archiwum po wskazane teczki, liczą je i odnoszą wynik. W Sparku pokojem jest <b>executor</b>: proces roboczy uruchomiony na jednej z maszyn. To executory czytają dane, liczą i zapisują wyniki.`),
      h3('Kierownik, czyli driver'),
      p(`Ktoś musi wiedzieć, co jest do zrobienia, i powiedzieć każdemu pokojowi, które teczki bierze. W Sparku robi to <b>driver</b>: proces, w którym działa Twój program. Układa plan, dzieli go na taski, rozsyła je executorom i pilnuje, czy się skończyły.`),
      table(
        ['W biurze', 'W Sparku', 'Co robi'],
        [
          ['Teczka z zamówieniami', '<b>Partycja</b>', 'Kawałek danych, który da się przeliczyć osobno'],
          ['„Przelicz tę teczkę”', '<b>Task</b>', 'Przeliczenie jednej partycji'],
          ['Pokój z pracownikami', '<b>Executor</b>', 'Proces na maszynie klastra. Wykonuje taski: czyta dane i liczy'],
          ['Kierownik', '<b>Driver</b>', 'Proces z Twoim programem. Planuje i rozsyła taski'],
          ['Archiwum z teczkami', '<b>Storage</b>', 'Miejsce, z którego czyta się dane i gdzie trafia wynik']
        ],
        'Analogia, do której wraca cały rozdział. Kolejne części dokładają do niej biurka, przegródki i awarię.'
      ),
      known(
        'Gdzie biuro pasuje, a gdzie nie',
        `Biuro dobrze oddaje podział ról: jeden planuje, wielu liczy, a dane leżą w osobnym miejscu. Dobrze oddaje też to, że kierownik wydaje polecenia, a nie przenosi teczek. Pracownicy sami biorą je z archiwum.`,
        `Analogia kończy się na ludziach. Pracownik biura myśli i może coś poprawić po swojemu. Executor wykonuje dokładnie to, co zapisano w planie. A „kartki z wynikami” to w Sparku dane, które executory trzymają w pamięci albo zapisują na swoich dyskach.`
      ),
      h3('Jedno zapytanie krok po kroku'),
      p(`Teraz to samo zlecenie w Sparku. Na chwilę zmieniamy liczby: pliki zamówień są czytane w ${app.partitions} partycjach, a aplikacja ma ${app.executors} executory. <b>Aplikacja</b> to jedno uruchomienie Twojego programu: jeden driver i jego executory.`),
      steps(
        `Driver dostaje Twój program i układa plan: odczyt, filtr, zapis.`,
        `Driver dzieli pracę na ${app.partitions} taski, po jednym na partycję.`,
        `Driver rozsyła taski executorom. Każdy executor dostaje ${perExecutor}.`,
        `Każdy task czyta swoją partycję ze storage, zostawia opłacone zamówienia i zapisuje plik wyniku.`,
        `Executory odsyłają driverowi informację, że taski się skończyły.`
      ),
      figure(`Ilustracja. Jedna aplikacja Sparka na początku i na końcu prostego zapytania. Liczba executorów i partycji jest dobrana do przykładu.`, {
        kind: 'clusters',
        panels: [
          {
            label: 'Start: driver rozsyła taski',
            nodes: [
              { name: 'Driver', note: `plan gotowy, ${app.partitions} taski do rozesłania` },
              { name: 'Executor 1', note: 'liczy partycje 1 i 2' },
              { name: 'Executor 2', note: 'liczy partycje 3 i 4' }
            ],
            shared: `Storage: pliki zamówień, czytane w ${app.partitions} partycjach`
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
      p(`Najważniejsze jest to, czego tu nie ma. W tym zapytaniu driver nie dotyka ani jednego wiersza. Rozsyła taski i odbiera informację, że się skończyły. Wiersze czytają i zapisują executory, prosto ze storage i prosto do storage. Teczki nie przechodzą przez biurko kierownika.`),
      known(
        'W Snowflake',
        `Te same role istnieją w Snowflake, tylko nie musisz ich rozróżniać. Ktoś planuje zapytanie i ktoś je liczy. Planowaniem zajmuje się warstwa cloud services, która między innymi parsuje i optymalizuje zapytania, a liczy virtual warehouse.`,
        `Analogia kończy się na tym, czyj jest kierownik. W Snowflake planowanie należy do usługi i nie zarządzasz jego pamięcią. W Sparku driver to proces Twojej aplikacji: ma swoją pamięć, swoje ograniczenia i może się wywrócić razem z Twoim programem. Wrócimy do tego w części ${part('pamiec-drivera')}.`
      ),
      warn(
        'Słowo „partycja” znaczy tu co innego',
        `W Sparku partycja to kawałek danych w trakcie obliczeń. To nie jest partycja tabeli, czyli podział danych na dysku. Nie jest to też mikropartycja Snowflake, która opisuje sposób zapisu danych.`
      ),
      deeper(
        'Skąd się biorą executory i gdzie działa driver',
        `Każda aplikacja ma jeden driver i własne executory. Maszyny przydziela im osobna usługa, <b>menedżer klastra</b> (cluster manager): Kubernetes, YARN albo wbudowany Spark Standalone.`,
        `Executory domyślnie działają tak długo, jak aplikacja. Ich liczba nie musi być stała. Dynamiczna alokacja, w Apache Spark domyślnie wyłączona, dokłada executory, gdy taski czekają w kolejce, i usuwa te, które stoją bezczynnie.`,
        `Driver może działać na maszynie, z której uruchamiasz program, albo wewnątrz klastra. Zależy to od trybu uruchomienia. Executory utrzymują z nim połączenie, dopóki aplikacja działa, więc driver musi być osiągalny w sieci z maszyn roboczych.`
      ),
      deeper(
        'Od czego zależy liczba partycji przy odczycie',
        `Przy czytaniu plików Apache Spark pakuje do jednej partycji najwyżej tyle bajtów, ile wynosi ustawienie <code>spark.sql.files.maxPartitionBytes</code>, domyślnie 128 MB. To limit planowania odczytu, a nie rozmiar każdej partycji ani jej zużycie pamięci.`
      )
    ]
  },
  {
    id: 'rownoleglosc',
    title: 'Ile pracy idzie naraz: partycje i rdzenie',
    blocks: [
      p(`Biuro ma osiem teczek i dwa pokoje. Czy osiem teczek liczy się jednocześnie? To zależy od tego, ile biurek stoi w pokojach. Przy jednym biurku liczy się jedna teczka naraz. Reszta czeka.`),
      p(`W Sparku biurkiem jest <b>rdzeń</b> procesora. Executor ma ich kilka i na każdym liczy jeden task naraz. O tym, ile pracy idzie jednocześnie, decydują więc dwie liczby: ile jest tasków i ile jest rdzeni.`),
      p(`Przyjmijmy, że każdy executor ma ${cluster.coresPerExecutor} rdzenie, partycje są równe, a zapytanie to znów odczyt, filtr i zapis.`),
      table(
        ['Executory', 'Rdzenie', 'Taski', 'Naraz', 'Tury', 'Bez pracy'],
        clusterCases.map(r => [String(r.executors), String(r.slots), String(r.tasks), String(r.busy), String(r.rounds), String(r.idle)]),
        'Ilustracja, nie pomiar. „Bez pracy” to rdzenie, dla których zabrakło tasków. „Tura” to uproszczenie: prawdziwe taski kończą się w różnym czasie, a zwolniony rdzeń od razu bierze następny task.'
      ),
      list(
        `<b>Wiersz 1.</b> ${waiting.tasks} tasków i ${waiting.slots} rdzenie, więc naraz liczą się ${waiting.busy}, a reszta czeka na wolny rdzeń. To biuro z początku tej części: dwa pokoje po dwa biurka.`,
        `<b>Wiersz 2.</b> Każdy z ${allAtOnce.tasks} tasków ma własny rdzeń. Kolejne executory niczego już w tym zapytaniu nie przyspieszą.`,
        `<b>Wiersz 3.</b> ${idle.idle} rdzeni stoi, bo nie ma więcej kawałków do rozdania. Biurka są, teczek brakuje.`,
        `<b>Wiersz 4.</b> Jeden executor liczy ${oneExecutor.tasks} tasków po ${oneExecutor.busy} naraz, w ${oneExecutor.rounds} turach.`
      ),
      p(`To samo w większej skali: 8 executorów po 4 rdzenie i 4 partycje to ${bigCluster.busy} taski naraz i ${bigCluster.idle} rdzeni bez pracy.`),
      p(`Reguła: <b>naraz liczy się najwyżej tyle tasków, ile jest wolnych rdzeni, i nigdy więcej, niż jest tasków.</b> Liczba partycji mówi więc, ile będzie tasków, a nie ile z nich działa jednocześnie.`),
      h3('Czego ta tabela nie mówi'),
      list(
        `<b>To jedno proste zapytanie.</b> Tabela opisuje odczyt, filtr i zapis, czyli pracę, w której partycje się nie spotykają. Zapytanie z sumą na dzień ma więcej kroków. O tym jest następna część.`,
        `<b>Więcej executorów bywa potrzebne mimo wolnych rdzeni.</b> To, że w wierszu 2 dodatkowe rdzenie stałyby bezczynnie, nie znaczy, że większy klaster nigdy nie pomoże. W innym kroku tego samego programu tasków może być dużo więcej.`,
        `<b>Partycje rzadko są równe.</b> Jedna wyraźnie większa od reszty potrafi zdominować czas całego zapytania.`
      ),
      known(
        'W Snowflake',
        `W Snowflake głównym pokrętłem jest rozmiar warehouse. W generacji 1 każdy kolejny rozmiar to dwa razy więcej kredytów za godzinę. W Sparku odpowiada temu liczba i rozmiar executorów.`,
        `Analogia kończy się na drugim pokrętle. W Sparku dochodzi liczba partycji, której w Snowflake nie dotykasz. Zbyt mało partycji zostawia rdzenie bez pracy, jak w wierszu 3. Jako punkt wyjścia przyjmuje się 2–4 partycje na każdy rdzeń klastra.`
      ),
      deeper(
        'Sprawdzone w lokalnym teście',
        `Tę zasadę widać w lokalnym teście z labu <code>labs/interview_bank/spark_checks.py</code>: ${lab.parallel.partitions} partycji przy <code>local[${lab.parallel.threads}]</code> dało ${lab.parallel.tasks} tasków, z których jednocześnie działały najwyżej ${lab.parallel.atOnce}. Zakres: ${lab.scope}.`,
        `<code>local[${lab.parallel.threads}]</code> to tryb lokalny z części ${part('spark-pyspark-databricks')}: cały Spark w jednym procesie z trzema wątkami roboczymi, bez osobnych executorów. Wynik pokazuje samą zasadę, a nie zachowanie klastra.`
      ),
      deeper(
        'Nazwy ustawień i wartości domyślne',
        `Liczbę rdzeni executora ustawia <code>spark.executor.cores</code>. Dwa rdzenie to założenie przykładu, a nie wartość domyślna: w Apache Spark domyślnie jest to 1 rdzeń na YARN i wszystkie rdzenie maszyny roboczej w trybie Standalone.`,
        `„Jeden rdzeń na task” to wartość domyślna ustawienia <code>spark.task.cpus</code>. Da się ją zmienić, a wtedy na executorze działa naraz mniej tasków, niż ma rdzeni.`,
        `Punkt wyjścia „2–4 partycje na rdzeń” pochodzi z dokumentacji Apache Spark.`
      )
    ]
  },
  {
    id: 'etapy-shuffle',
    title: 'Gdy kawałki muszą się spotkać: shuffle, etapy i joby',
    blocks: [
      p(`Do tej pory każda teczka była liczona osobno i nikt niczego nie musiał uzgadniać. Wracamy do zlecenia z części ${part('jedna-maszyna')}: przychód z opłaconych zamówień na dzień. Tam wyszło, że żaden kawałek nie zna pełnej odpowiedzi.`),
      h3('Problem: kto złoży sumy częściowe'),
      p(`Trzy teczki zostały przeliczone i przy każdej leżą kartki z sumami częściowymi. Razem jest ich ${partialCount}. Kartki z dnia 11-02 leżą przy wszystkich trzech teczkach. Ktoś musi je zebrać w jednym miejscu i dodać.`),
      p(`Pierwsza myśl: niech wszystko trafi do kierownika. To zły pomysł. Kierownik jest jeden, a przy prawdziwych danych kartek są miliony. Biuro robi to inaczej.`),
      h3('Intuicja: ponumerowane przegródki'),
      p(`W biurze stoją ponumerowane przegródki. Wszyscy stosują tę samą regułę: dzień zamówienia wyznacza numer przegródki. Dlatego kartki z dnia 11-02 zawsze lądują razem, niezależnie od tego, kto je liczył.`),
      p(`Potem pracownicy biorą po jednej przegródce i sumują jej zawartość. Kierownik znów tylko wydaje polecenia. Praca ma więc dwie fazy. W pierwszej liczy się teczki. W drugiej przegródki. Między fazami kartki zmieniają miejsce.`),
      h3('W Sparku: shuffle'),
      p(`To przełożenie kartek nazywa się w Sparku <b>shuffle</b>: przeniesienie wierszy do nowych partycji, tak żeby te z tym samym kluczem leżały razem. Tutaj kluczem jest dzień, a przegródka to nowa partycja.`),
      figure(`Ilustracja. Suma na dzień w dwóch fazach, na danych z części ${part('jedna-maszyna')}. Dla czytelności każdy dzień trafia do osobnej partycji. W praktyce liczbę partycji po shuffle'u dobiera Spark i w jednej może wylądować wiele dni.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Etap 1: jeden task na kawałek wejścia',
            steps: chunks.map(c => ({ name: `Task ${c.name}`, where: `filtr, potem ${sums(partialSums(c).length)}`, hot: false }))
          },
          {
            label: 'Etap 2: po shuffle\'u, jeden task na dzień',
            steps: dailyRevenue.map(d => ({ name: d.day, where: `${d.parts.filter(Boolean).join(' + ')} = ${d.total}`, hot: true }))
          }
        ]
      }),
      p(`W pierwszej fazie każdy task filtruje swój kawałek i liczy sumy częściowe. Z ${paidCount} opłaconych zamówień robi się ${partialCount} sum częściowych i tylko one zmieniają miejsce. W drugiej fazie każdy task dostaje komplet sum dla swoich dni i dodaje je do wyniku.`),
      h3('Dlaczego shuffle bywa drogi'),
      p(`W naszym przykładzie shuffle jest tani, bo sumy częściowe skurczyły dane do ${partialCount} kartek. Drogi robi się wtedy, gdy kartek jest prawie tyle, ile zamówień. Tak jest przy grupowaniu po kliencie zamiast po dniu, gdy prawie każdy klient ma własną kartkę. I tak jest przy łączeniu dwóch tabel, gdzie przenieść trzeba całe wiersze, a nie sumy.`),
      p(`Każdą taką kartkę trzeba zapisać, przenieść przez całe biuro i odczytać po drugiej stronie. W Sparku oznacza to zapis na dysk, zamianę danych na bajty do wysłania i przesłanie ich siecią między maszynami. Dlatego shuffle bywa najdroższą częścią zapytania, a w dalszych rozdziałach o Sparku często pada pytanie, czy da się go uniknąć albo zmniejszyć.`),
      h3('Etapy i joby'),
      p(`Fazy mają w Sparku nazwę: <b>etap</b> (stage). Etap to część pracy, którą da się wykonać bez przenoszenia danych między partycjami. Granicę między etapami wyznacza shuffle: drugi etap może ruszyć dopiero wtedy, gdy pierwszy się skończy. Etap to coś innego niż tura z poprzedniej części. Tura mówiła, ile tasków mieści się naraz na rdzeniach.`),
      p(`Całe zlecenie, od odczytu do wyniku, nazywa się w Sparku <b>job</b>. Trzy pojęcia układają się w prostą hierarchię.`),
      table(
        ['Pojęcie', 'Co to jest', 'W przykładzie'],
        [
          ['<b>Job</b>', 'Obliczenie uruchomione po to, żeby dostać wynik, na przykład zapisać go albo ściągnąć', 'Zapis przychodu na dzień'],
          ['<b>Etap</b> (stage)', 'Część joba między przeniesieniami danych', `Dwa: przed shuffle'em i po nim`],
          ['<b>Task</b>', 'Przeliczenie jednej partycji w ramach jednego etapu', `${chunks.length} w etapie 1 i ${dailyRevenue.length} w etapie 2`]
        ],
        'Definicje według dokumentacji Apache Spark. Liczby z ilustracji wyżej.'
      ),
      p(`Stąd poprawka do reguły z części ${part('driver-executory')}. „Jeden task na partycję” obowiązuje <b>w ramach etapu</b>. Zapytanie z dwoma etapami ma dwa zestawy tasków, a liczba partycji w każdym etapie może być inna.`),
      h3('Kiedy shuffle jest, a kiedy go nie ma'),
      list(
        `<b>Zwykle wymagają go</b> operacje, w których wiersze z tym samym kluczem muszą się spotkać: grupowanie i łączenie tabel.`,
        `<b>Nie wymagają go</b> operacje liczone wiersz po wierszu, takie jak filtr czy wybór kolumn.`,
        `<b>Nie każdy join i nie każde grupowanie go potrzebuje.</b> Mała tabela może zostać rozesłana do executorów w całości, a dane bywają już podzielone po kluczu.`
      ),
      known(
        'W SQL',
        `W hurtowni piszesz <code>GROUP BY</code> albo <code>JOIN</code> i nie zastanawiasz się, jak wiersze z tym samym kluczem trafią w jedno miejsce. W Sparku piszesz to samo i też nie sterujesz tym ręcznie.`,
        `Analogia kończy się na widoczności. W Sparku to spotkanie ma nazwę, osobny koszt i ślad w narzędziach diagnostycznych. Przy wolnym zapytaniu pierwsze pytanie brzmi zwykle: ile jest shuffle'i i ile danych przez nie przechodzi.`
      ),
      deeper(
        'Sprawdzone w lokalnym teście',
        `Że przy sumie przez shuffle przechodzą sumy częściowe, a nie wszystkie wiersze, widać w lokalnym teście z labu <code>labs/interview_bank/spark_checks.py</code>. Grupowanie z sumą na ${thousands(lab.partialAgg.rows)} wierszy, ${lab.partialAgg.keys} kluczach i ${lab.partialAgg.partitions} partycjach wejścia zapisało do shuffle'u ${lab.partialAgg.shuffled} rekordów, czyli ${lab.partialAgg.keys} kluczy razy ${lab.partialAgg.partitions} partycje. Zakres: ${lab.scope}, tryb <code>local[3]</code>.`,
        `Join w tym samym teście przesłał wszystkie ${thousands(lab.partialAgg.rows)} wierszy.`
      ),
      deeper(
        'Ile partycji jest po shuffle\'u i ile jobów widać',
        `Liczbę partycji po shuffle'u dla joinów i agregacji wyznacza w Apache Spark ustawienie <code>spark.sql.shuffle.partitions</code>, domyślnie 200. Przy małych danych większość z nich byłaby pusta, więc mechanizm Adaptive Query Execution (AQE) potrafi w trakcie wykonania skleić sąsiednie małe partycje.`,
        `Spark zachowuje pliki zapisane podczas shuffle'u, żeby przy ponownym liczeniu nie tworzyć ich od nowa.`,
        `Jedna prośba o wynik nie zawsze oznacza dokładnie jeden job w narzędziach Sparka. Zależy to od operacji i od AQE. Hierarchia job, etap, task zostaje ta sama.`
      )
    ]
  }
];
