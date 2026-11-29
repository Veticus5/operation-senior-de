import { deeper, figure, h3, known, list, p, plan, sql, table, warn } from '../blocks';
import type { KbSection } from '../types';
import { clustering, commits, compactedMb, compaction, compactionStates, filesAt, filesToOpen, optimizeCommit, part, rowsAt } from './example';

/** Części 9–10: wydajność. Małe pliki i OPTIMIZE, data skipping, liquid clustering, partycje, Z-order. */

const withOptimize = [...commits, optimizeCommit];
const beforeOptimize = filesAt(optimizeCommit.version - 1, withOptimize);
const afterOptimize = filesAt(optimizeCommit.version, withOptimize);
const customerIds = Array.from({ length: 1000 }, (_, i) => String(i + 1));
const [scattered, clustered] = clustering.layouts;

export const performance: KbSection[] = [
  {
    id: 'male-pliki-optimize',
    title: 'Małe pliki i OPTIMIZE',
    blocks: [
      p(`Job dopisuje do tabeli małą porcję danych co kilka minut. Każda porcja to osobny commit i osobny, mały plik. Dane się zgadzają, wersje są poprawne, a mimo to zapytania robią się coraz wolniejsze.`),
      h3('Dlaczego dużo małych plików spowalnia odczyt'),
      p(`Wyobraź sobie, że masz przeczytać 120 stron. Raz dostajesz je jako jedną książkę. Drugi raz jako 24 koperty po 5 stron, z których każdą trzeba znaleźć, otworzyć i odłożyć. Tekstu jest tyle samo, ale sporo czasu idzie na koperty. A prawdziwa tabela ma takich kopert tysiące.`),
      p(`Z plikami jest tak samo. Dla każdego pliku silnik musi pobrać wpis z listy, wczytać stopkę (metadane na końcu pliku Parquet) i zaplanować osobne zadanie odczytu. Przy setkach drobnych plików obsługa plików trwa dłużej niż czytanie danych. To <b>small files problem</b>.`),
      h3('Skąd się biorą małe pliki'),
      list(
        `<b>Częste małe zapisy</b>: streaming, MERGE uruchamiany co kilka minut, ładowanie plik po pliku.`,
        `<b>Zapis rozbity na zbyt wiele kawałków.</b> Spark dzieli dane na porcje (partycje Sparka) i przetwarza je równolegle, a każda porcja zapisuje własny plik. Po joinie albo agregacji tych porcji bywa znacznie więcej, niż potrzeba: wartość domyślna Apache Spark to 200. Mała paczka rozpada się wtedy na 200 drobnych plików. Szczegóły są w rozdziałach o Sparku.`,
        `<b>Podział tabeli na zbyt wiele katalogów.</b> O partycjonowaniu tabeli jest następna część.`
      ),
      h3('OPTIMIZE: sklejanie plików'),
      p(`<code>OPTIMIZE</code> przepisuje małe pliki w mniejszą liczbę większych. Ta operacja nazywa się <b>compaction</b>, po polsku kompaktowanie. Najpierw na naszej tabeli <code>orders</code>, która po czterech commitach ma dwa pliki.`),
      sql(`OPTIMIZE orders;`),
      table(
        ['', 'Pliki tabeli', 'Wiersze', 'Wersja'],
        [
          ['Przed OPTIMIZE', beforeOptimize.map(f => f.path).join(', '), String(rowsAt(optimizeCommit.version - 1, withOptimize).length), String(optimizeCommit.version - 1)],
          ['Po OPTIMIZE', afterOptimize.map(f => f.path).join(', '), String(rowsAt(optimizeCommit.version, withOptimize).length), String(optimizeCommit.version)]
        ],
        'Ilustracja: model protokołu, nie zapis z prawdziwej tabeli.'
      ),
      p(`OPTIMIZE to commit jak każdy inny: akcja <code>add</code> dla nowego pliku <code>${optimizeCommit.add[0].path}</code> i akcje <code>remove</code> dla plików <code>${optimizeCommit.remove.join('</code> i <code>')}</code>. Zapytanie zwraca te same ${rowsAt(optimizeCommit.version, withOptimize).length} wiersze co przed chwilą. Zmienił się tylko układ plików, a tabela ma nową wersję.`),
      p(`Teraz przykład w większej skali. Po dniu zapisów tabela ma ${compaction.smallFiles} pliki po ${compaction.smallMb} MB.`),
      table(
        ['Stan tabeli', 'Pliki bieżącej wersji', 'Pliki w magazynie', 'Dane w magazynie'],
        compactionStates.map(s => [s.label, String(s.current), String(s.stored), `${s.storedMb} MB`]),
        'Ilustracja, nie pomiar. Prawdziwe tabele mają tysiące plików, a rozmiar docelowy pliku dobiera platforma.'
      ),
      p(`Po OPTIMIZE zapytanie otwiera jeden plik zamiast ${compaction.smallFiles}. Ale danych w magazynie przybyło: z ${compactedMb} do ${2 * compactedMb} MB. Stare pliki nadal leżą, bo potrzebują ich wcześniejsze wersje. Dopiero VACUUM po okresie retencji usuwa stare pliki i magazyn się zmniejsza. Od tej chwili wersji sprzed OPTIMIZE nie da się już odczytać.`),
      p(`To dwa narzędzia na dwa różne problemy. OPTIMIZE przyspiesza odczyt i miejsca nie zwalnia. VACUUM zwalnia miejsce i zapytań nie przyspiesza.`),
      known(
        'W Snowflake',
        `W Snowflake tego problemu nie widzisz. Mikropartycje powstają automatycznie, a ich rozmiarem zarządza usługa.`,
        `Analogia kończy się na odpowiedzialności. W tabeli Delta liczba i rozmiar plików wynikają z tego, jak piszesz: jak często, ile danych naraz i z ilu zadań. Ktoś musi potem pliki skleić: Twój job albo automaty platformy opisane niżej.`
      ),
      h3('Co Databricks robi sam'),
      list(
        `<b>Optimized writes</b> układają dane przed zapisem tak, żeby powstało mniej, większych plików.`,
        `<b>Auto compaction</b> skleja małe pliki zaraz po udanym zapisie, na tym samym klastrze. Według dokumentacji oba mechanizmy są zawsze włączone dla MERGE, UPDATE i DELETE.`,
        `<b>Predictive optimization</b> sama uruchamia OPTIMIZE i VACUUM, ale tylko na tabelach, których plikami zarządza platforma. Nazywają się tabelami managed i opisuje je część ${part('unity-catalog')}. Na pozostałych tabelach nadal planujesz własne joby.`
      ),
      p(`Zakres: to zachowanie Databricks. Delta Lake uruchamiany poza Databricks ma OPTIMIZE, ale tych automatów nie należy zakładać.`),
      deeper(
        'Predictive optimization: warunki',
        `Predictive optimization jest domyślnie włączona, ale konto, katalog albo schemat mogą ją wyłączyć. Wymaga obsługiwanego regionu. Poza OPTIMIZE i VACUUM uruchamia też ANALYZE, czyli zbieranie statystyk. Tabel external nie obejmuje.`
      ),
      deeper(
        'Jak duże są pliki po OPTIMIZE',
        `Rozmiar docelowy pliku nie jest jedną stałą. Dokumentacja opisuje automatyczne dostrajanie: 256 MB dla tabel poniżej 2,56 TB, rosnąco do 1 GB dla tabel powyżej 10 TB.`,
        `Kompaktowanie jest idempotentne: drugi OPTIMIZE na tych samych danych nie ma nic do zrobienia. OPTIMIZE nie blokuje czytających, bo każdy czytelnik pracuje na swojej wersji tabeli.`
      )
    ]
  },
  {
    id: 'data-skipping-clustering',
    title: 'Data skipping, liquid clustering i partycjonowanie',
    blocks: [
      p(`Duże pliki to połowa sukcesu. Druga połowa to pytanie, ile z nich w ogóle trzeba otworzyć. Weźmy inną, większą tabelę zamówień: cztery pliki, tysiąc klientów i kolumna <code>customer_id</code> z numerem klienta. Zapytanie szuka zamówień jednego klienta.`),
      sql(`SELECT *\nFROM orders\nWHERE customer_id = ${clustering.value};`),
      h3('Data skipping: pomijanie plików bez otwierania'),
      p(`W Snowflake znasz to pod nazwą pruning. Usługa trzyma dla każdej mikropartycji zakres wartości kolumn i pomija te, które nie mogą zawierać wyniku. W tabeli Delta jest tak samo, tylko mikropartycją jest plik Parquet, a statystyki leżą w logu, w akcji <code>add</code> każdego pliku.`),
      p(`Delta zapisuje tam najmniejszą i największą wartość kolumn. Jeśli szukana wartość nie mieści się między nimi, plik można pominąć bez otwierania. To <b>data skipping</b>. Według dokumentacji Databricks statystyki są domyślnie zbierane dla pierwszych 32 kolumn tabeli.`),
      figure(`Ilustracja. Cztery pliki tej samej tabeli w dwóch układach. Pod każdym plikiem jest zakres <code>customer_id</code>. Zakresy wymyślone.`, {
        kind: 'partitions',
        units: customerIds,
        filter: { label: `Filtr: customer_id = ${clustering.value}`, range: [clustering.value, clustering.value] },
        layouts: clustering.layouts.map(l => ({ label: l.label, note: l.note, parts: l.files })),
        legend: { read: 'otwierany', skipped: 'pominięty', count: 'otwierane pliki' }
      }),
      p(`W pierwszym układzie w każdym pliku są klienci z całego zakresu. Numer ${clustering.value} mieści się między minimum a maksimum każdego pliku, więc statystyki nie pozwalają pominąć żadnego: trzeba otworzyć ${filesToOpen(scattered.files, clustering.value)} z ${scattered.files.length}.`),
      p(`W drugim układzie podobne wartości leżą razem i zakresy się nie nakładają. Trzy pliki odpadają na podstawie samych statystyk z logu. Zostaje ${filesToOpen(clustered.files, clustering.value)} z ${clustered.files.length}. Ten jeden plik nadal trzeba przeczytać i przefiltrować, bo są w nim też inni klienci.`),
      p(`Wniosek: data skipping sam z siebie niczego nie daje. Pomaga tylko wtedy, gdy podobne wartości leżą w tych samych plikach. Ktoś musi więc dane ułożyć.`),
      h3('Liquid clustering: po czym układać dane'),
      p(`Na Databricks robi to <b>liquid clustering</b>. W definicji tabeli, klauzulą <code>CLUSTER BY</code>, mówisz, po których kolumnach układać dane. Układaniem zajmuje się OPTIMIZE, przyrostowo: porządkuje to, co jeszcze nie jest uporządkowane.`),
      sql(`CREATE TABLE orders (\n  id BIGINT,\n  customer_id BIGINT,\n  amount DECIMAL(10, 2)\n) CLUSTER BY (customer_id);`),
      p(`Według dokumentacji Databricks liquid clustering zastępuje partycjonowanie i Z-ordering i jest zalecany dla wszystkich nowych tabel.`),
      known(
        'W Snowflake',
        `W Snowflake mówisz kluczem klastrowania, po czym układać dane, a Automatic Clustering robi to w tle. W Delcie <code>CLUSTER BY</code> pełni rolę klucza klastrowania.`,
        `Analogia kończy się na tym, kto układa. W Snowflake robi to usługa. W Delcie układa OPTIMIZE, uruchamiany przez Twój job albo przez predictive optimization, jeśli tabela jest managed. Na tabeli external bez własnego harmonogramu deklaracja <code>CLUSTER BY</code> niewiele zmieni dla danych, które zostały już zapisane.`
      ),
      p(`Trzy rzeczy, które warto wiedzieć przy wyborze kluczy:`),
      list(
        `<b>Najwyżej cztery klucze.</b> Wybiera się kolumny najczęściej używane w filtrach i joinach, a dla tabeli zasilanej przez MERGE także klucz MERGE. Wtedy zmieniane wiersze leżą w niewielu plikach i MERGE przepisuje mniej (część ${part('merge')}).`,
        `<b>Klucze można zmienić</b> bez przepisywania istniejących danych. Stare dane zachowują wtedy stary układ.`,
        `<b>Nie łączy się</b> z partycjonowaniem ani z Z-orderingiem na tej samej tabeli.`
      ),
      h3('Partycjonowanie: starszy sposób'),
      p(`Zanim pojawił się liquid clustering, dane układało się przez <b>partycjonowanie tabeli</b>: pliki są dzielone na katalogi według wartości kolumny.`),
      plan(`orders/\n  order_date=2026-11-26/\n    part-0001.parquet\n  order_date=2026-11-27/\n    part-0002.parquet\n    part-0003.parquet`, 'Tabela partycjonowana po order_date'),
      p(`Zapytanie z filtrem po dacie czyta tylko katalog tego dnia. Dla kolumny o niewielu wartościach, takiej jak data, to proste i skuteczne.`),
      p(`Problemy są dwa. Kolumna o wielu wartościach, na przykład identyfikator klienta, daje ogromną liczbę katalogów z drobnymi plikami, czyli small files problem z poprzedniej części. A zmiana kolumny partycjonującej oznacza przepisanie całej tabeli. Partycjonowana tabela nie skorzysta też z row-level concurrency z części ${part('rownolegle-zapisy')}.`),
      warn('Partycja tabeli to nie partycja Sparka', `Partycja Sparka to porcja danych dla jednego taska w trakcie obliczeń. Partycja tabeli to katalog na dysku. Jedno słowo, dwie różne rzeczy.`),
      h3('Z-ordering'),
      p(`<b>Z-ordering</b> to starszy sposób na to samo: układa podobne wartości w tych samych plikach. Kolumny podaje się w poleceniu <code>OPTIMIZE … ZORDER BY</code>, a nie w definicji tabeli. Trzeba więc pamiętać o nich przy każdym uruchomieniu.`),
      h3('Co wybrać'),
      table(
        ['Sposób', 'Gdzie się go deklaruje', 'Kiedy'],
        [
          ['<b>Liquid clustering</b>', '<code>CLUSTER BY</code> w definicji tabeli', 'Nowe tabele. To zalecenie dokumentacji Databricks'],
          ['<b>Partycjonowanie</b>', 'Kolumna partycji w definicji tabeli', 'Istniejące tabele z kolumną o niewielu wartościach, zwykle datą'],
          ['<b>Z-ordering</b>', '<code>ZORDER BY</code> w poleceniu OPTIMIZE', 'Starsze tabele, które już go używają']
        ],
        'Pierwszy wiersz to zalecenie z dokumentacji. Dwa pozostałe to ocena praktyczna, a nie cytat.'
      ),
      deeper(
        'Zakres i szczegóły',
        `Po zmianie kluczy stare dane można przepisać w nowym układzie poleceniem <code>OPTIMIZE FULL</code>. <code>CLUSTER BY AUTO</code> oddaje wybór kluczy platformie i wymaga predictive optimization, czyli tabeli managed w Unity Catalog.`,
        `Liquid clustering jest ogólnie dostępny dla tabel Delta na Databricks. Minimalne wersje Databricks Runtime, także dla <code>OPTIMIZE FULL</code> i <code>CLUSTER BY AUTO</code>, są w tabeli wersji w części ${part('wybor-platformy')}. Dostępność w Delta Lake poza Databricks nie była sprawdzana.`,
        `Dokumentacja Databricks opisuje Z-ordering jako operację, która nie jest idempotentna, ale ma działać przyrostowo. Zdanie „ZORDER nie jest przyrostowy” jest więc za proste.`
      )
    ]
  }
];
