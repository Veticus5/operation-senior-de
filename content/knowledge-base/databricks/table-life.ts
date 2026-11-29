import { deeper, figure, h3, known, list, p, plan, python, sql, steps, table, tables } from '../blocks';
import type { KbMiniTable, KbSection } from '../types';
import {
  checkpoint,
  commits,
  crash,
  crashBefore,
  crashPlanned,
  crashSeen,
  crashWritten,
  dvUpdate,
  filesAt,
  lastVersion,
  logFilesWith,
  logFilesWithout,
  part,
  rowsAt,
  writtenUntil
} from './example';

/** Części 2–4: życie pojedynczej tabeli Delta, od katalogu plików do deletion vectors. */

const ordersAt = (version: number): KbMiniTable => ({
  name: `orders, wersja ${version}`,
  key: ['id'],
  columns: ['id', 'customer', 'status', 'amount'],
  rows: rowsAt(version).map(r => [String(r.id), r.customer, r.status, String(r.amount)])
});
const commitRows = commits.map(c => [
  `<b>${c.version}</b>: ${c.operation}`,
  [...c.add.map(f => `add ${f.path}`), ...c.remove.map(path => `remove ${path}`)].join(', '),
  filesAt(c.version).map(f => f.path).join(', '),
  String(rowsAt(c.version).length)
]);
const logName = (version: number) => `${String(version).padStart(20, '0')}.json`;
const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const rowsWord = (n: number) => `${n} ${plural(n, 'wiersz', 'wiersze', 'wierszy')}`;
const filesNow = filesAt(lastVersion);
const written = writtenUntil(lastVersion);

export const tableLife: KbSection[] = [
  {
    id: 'katalog-plikow',
    title: 'Tabela od środka: katalog plików i czego mu brakuje',
    blocks: [
      p(`Zacznijmy od najprostszej tabeli na plikach, jeszcze bez Delta Lake. Tabela zamówień to katalog, a w nim pliki Parquet.`),
      plan(`orders/\n  ${crash.before.map(f => `${f.name}.parquet    ${f.rows} zamówień`).join('\n  ')}`, 'Tabela orders jako katalog plików Parquet'),
      p(`Reguła czytania jest jedna: wylistuj katalog i przeczytaj każdy plik, który w nim leży. Tak właśnie robi Spark, gdy dostaje ścieżkę do katalogu.`),
      python(`orders = spark.read.parquet(path)\norders.count()`, 'PySpark: tabela to katalog'),
      list(
        `<code>path</code> to ścieżka katalogu w magazynie. Spark nie pyta żadnej usługi, czym jest tabela. Bierze pliki, które znajdzie w katalogu.`,
        `<code>count()</code> zwróci ${crashBefore}: tyle wierszy jest razem w obu plikach.`
      ),
      p(`Program albo zapytanie, które czyta tabelę, będziemy dalej nazywać <b>czytelnikiem</b>. Dla czytelnika ta tabela ma ${crashBefore} zamówień.`),
      p(`To działa, dopóki nikt niczego nie zmienia. Oto cztery zwykłe sytuacje, w których reguła „tabela to wszystko, co leży w katalogu” zawodzi.`),
      h3('Sytuacja 1: job pada w połowie zapisu'),
      p(`Nocny job ma dopisać ${crashPlanned - crashBefore} zamówień w ${crash.planned.length} plikach po ${crash.planned[0].rows}. Po dwóch plikach klaster traci maszynę i job kończy się błędem. O 8:00 ktoś otwiera raport sprzedaży.`),
      plan(
        `orders/\n  ${[...crash.before.map(f => `${f.name}.parquet    ${f.rows} zamówień`), ...crashWritten.map(f => `${f.name}.parquet    ${f.rows} zamówień, nowy`)].join('\n  ')}\n\n${crash.planned.filter(f => !f.written).map(f => f.name).join(' i ')}: nie powstały`,
        'Ten sam katalog po przerwanym jobie'
      ),
      p(`Czytelnik listuje katalog, znajduje cztery pliki i czyta wszystkie. Raport pokaże ${crashSeen} zamówień. Ta liczba nigdy nie była prawdziwa: przed jobem było ${crashBefore}, po nim miało być ${crashPlanned}. I nikt nie dostał błędu, bo czytelnik nie ma jak odróżnić pliku z udanego zapisu od pliku z zapisu przerwanego.`),
      p(`W Snowflake takiej sytuacji nie zobaczysz. <code>INSERT</code> jest transakcją: udaje się w całości albo wcale.`),
      h3('Sytuacja 2: trzeba zmienić jeden wiersz'),
      p(`Klient zmienia status jednego zamówienia z pliku <code>${crash.before[0].name}</code>. Pliku Parquet nie poprawia się w miejscu. Dane są w nim spakowane kolumnami, więc zmiana jednej wartości oznacza zapisanie pliku od nowa.`),
      p(`Trzeba więc zapisać nowy plik z poprawionym wierszem i skasować stary. To dwa osobne kroki. Czytelnik, który trafi między nie, zobaczy oba pliki naraz, czyli ${crash.before[0].rows} zamówień policzonych podwójnie. Przy odwrotnej kolejności kroków nie zobaczy żadnego z nich.`),
      h3('Sytuacja 3: dwa joby piszą naraz'),
      p(`Jeden job dopisuje nowe zamówienia, drugi w tym samym czasie poprawia stare. Katalog przyjmie wszystko. Nikt nie sprawdzi, czy drugi job nie przepisał właśnie pliku na podstawie danych, które pierwszy przed chwilą zmienił.`),
      h3('Sytuacja 4: trzeba wrócić do wczoraj'),
      p(`Ktoś błędnie nadpisał dane. W katalogu leżą pliki nowe i może część starych. Nic jednak nie mówi, które z nich składały się na tabelę wczoraj o 17:00.`),
      h3('Wspólna przyczyna i pomysł na rozwiązanie'),
      p(`Te cztery kłopoty mają jedno źródło. Katalog odpowiada na pytanie „jakie pliki tu leżą”. Nie odpowiada na pytanie „które pliki tworzą tabelę w tej chwili”. Dopóki oba pytania mają tę samą odpowiedź, wszystko działa. Każda zmiana je rozjeżdża.`),
      p(`Rozwiązanie jest proste i warto je zobaczyć, zanim padnie jego nazwa. Obok plików trzymamy <b>listę</b>: te pliki tworzą tabelę. Czytelnik nie listuje katalogu, tylko czyta listę. Plik, którego nie ma na liście, dla niego nie istnieje.`),
      p(`Wróćmy do przerwanego joba. Job zapisał dwa pliki, ale nie zdążył dopisać ich do listy.`),
      figure(`Ilustracja. Ten sam katalog po przerwanym jobie, czytany na dwa sposoby. Liczby wymyślone. To najprostszy przypadek, a nie pomiar.`, {
        kind: 'stacks',
        columns: [
          {
            label: `Czytanie katalogu: raport pokazuje ${crashSeen}`,
            layers: [...crash.before, ...crashWritten].map(f => ({ name: f.name, text: `${f.rows} wierszy, czytany` }))
          },
          {
            label: `Czytanie listy: raport pokazuje ${crashBefore}`,
            layers: [...crash.before.map(f => ({ name: f.name, text: `${f.rows} wierszy, czytany` })), ...crashWritten.map(f => ({ name: f.name, text: `${f.rows} wierszy, nie ma go na liście` }))]
          }
        ]
      }),
      p(`Raport czyta listę i pokazuje ${crashBefore} zamówień, czyli ostatni poprawny stan. Dwa osierocone pliki leżą w katalogu i nikomu nie przeszkadzają. Ponowiony job zapisze komplet plików i dopiero na końcu, jednym ruchem, zmieni listę.`),
      p(`Dokładnie to robi <b>Delta Lake</b>. Tabela Delta to katalog plików Parquet plus taka lista, prowadzona w sposób, który rozwiązuje wszystkie cztery sytuacje.`),
      table(
        ['Sytuacja', 'Sam katalog Parquet', 'Tabela Delta', 'Gdzie w rozdziale'],
        [
          ['Przerwany zapis', 'Czytelnik widzi połowę plików', 'Plików spoza listy nikt nie widzi', `część ${part('log-transakcyjny')}`],
          ['Zmiana wiersza', 'Dwa kroki i stan pośredni między nimi', 'Nowy plik i zmiana listy w jednym kroku', `części ${part('log-transakcyjny')} i ${part('checkpoint-deletion-vectors')}`],
          ['Dwóch piszących naraz', 'Nikt nie wykrywa kolizji', 'Kolizję wykrywa się przy zmianie listy', `część ${part('rownolegle-zapisy')}`],
          ['Powrót do wczoraj', 'Nie wiadomo, co było tabelą', 'Każda zmiana listy to nowa wersja tabeli', `część ${part('time-travel-vacuum')}`]
        ],
        'Kolumna „Tabela Delta” opisuje protokół Delta, a nie konkretną wersję Databricks.'
      ),
      deeper(
        'Czy Spark naprawdę zostawia połowę plików',
        `Nie zawsze. W uproszczeniu: Apache Spark przy zapisie do katalogu nie pisze od razu na miejsce. Taski, czyli najmniejsze jednostki pracy Sparka, wykonywane równolegle na maszynach klastra, zapisują pliki w lokalizacji tymczasowej, a na końcu pliki są przenoszone przez zmianę nazwy. Dzięki temu niepełny wynik widać krócej.`,
        `Dokumentacja Apache Spark zastrzega jednak, że object storage to nie system plików. Zmiana nazwy bywa tam wolna, a po awarii może zostawić magazyn w nieznanym stanie. Zależy to od magazynu: dla S3 dokumentacja oznacza zmianę nazwy katalogu jako niebezpieczną, dla Azure (sterownik ABFS) jako bezpieczną. Przykład wyżej pokazuje więc najprostszy przypadek, a nie jedyne możliwe zachowanie.`
      ),
      known(
        'W Snowflake',
        `W Snowflake plików nie widzisz, a <code>INSERT</code> zapisuje się w całości albo wcale. Pilnuje tego usługa, bo tylko ona ma dostęp do magazynu danych. Delta Lake daje tę samą obietnicę dla jednej tabeli, ale na plikach w otwartym formacie, które leżą w Twoim magazynie.`,
        `Analogia kończy się na tym, kto pilnuje. Tu nie ma usługi, która stoi przed każdym dostępem do plików. Gwarancja działa, dopóki wszyscy piszący trzymają się protokołu Delta. Kto ma uprawnienia do magazynu, może skasować plik z pominięciem listy i zepsuć tabelę. Dlatego potrzebna jest warstwa uprawnień, czyli Unity Catalog z części ${part('unity-catalog')}.`
      )
    ]
  },
  {
    id: 'log-transakcyjny',
    title: 'Transaction log: dziennik zmian tabeli',
    blocks: [
      p(`Lista plików z poprzedniej części ma w Delta Lake konkretną postać. I nie jest to jedna lista, którą się poprawia, tylko dziennik.`),
      h3('Intuicja: zeszyt zamiast tablicy'),
      p(`Listę plików można prowadzić na dwa sposoby. Pierwszy to tablica, na której ścierasz stary stan i piszesz nowy. Zawsze widać stan bieżący, ale po poprzednim nie ma śladu. A kto spojrzy w trakcie ścierania, zobaczy bałagan.`),
      p(`Drugi sposób to zeszyt, w którym niczego się nie skreśla. Każda zmiana to nowy wpis na nowej, ponumerowanej stronie: „dodaj plik X”, „plik Y już nie obowiązuje”. Stan bieżący dostajesz, czytając zeszyt od pierwszej strony.`),
      p(`Delta Lake wybiera zeszyt. Nazywa się on <b>transaction log</b>, po polsku log transakcyjny.`),
      h3('Jak to wygląda na dysku'),
      p(`Tworzymy tabelę <code>orders</code> z trzema zamówieniami.`),
      tables(`Tabela orders zaraz po utworzeniu. Dane wymyślone.`, ordersAt(0)),
      plan(`orders/\n  _delta_log/\n    ${logName(0)}\n  part-a.parquet`, 'Katalog tabeli po utworzeniu'),
      p(`W katalogu są dwie rzeczy. Plik danych <code>part-a.parquet</code> z trzema wierszami oraz podkatalog <code>_delta_log</code>, czyli log. Prawdziwe nazwy plików danych są długie i losowe, tutaj je skracamy.`),
      p(`Każdy wpis logu to jeden mały plik JSON i nazywa się <b>commit</b>. W środku są <b>akcje</b>, czyli pojedyncze polecenia zmiany listy. Najważniejsza akcja pierwszego commitu mówi: dodaj plik do tabeli.`),
      plan(`{"add": {"path": "part-a.parquet",\n         "stats": {"numRecords": 3}}}`, `_delta_log/${logName(0)}, w uproszczeniu`),
      p(`Pliki logu mają kolejne numery, dopełnione zerami do 20 cyfr. Numer commitu to <b>wersja tabeli</b>. Nasza tabela jest w wersji 0.`),
      h3('INSERT: nowy plik i nowy wpis'),
      p(`Dopisujemy dwa zamówienia.`),
      sql(`INSERT INTO orders VALUES\n  (4, 'Daria', 'new', 50),\n  (5, 'Emil', 'new', 310);`),
      plan(`orders/\n  _delta_log/\n    ${logName(0)}\n    ${logName(1)}   nowy\n  part-a.parquet\n  part-b.parquet              nowy`, 'Katalog tabeli po INSERT'),
      p(`Zapis ma dwa kroki i liczy się ich kolejność. Najpierw powstaje plik danych <code>part-b.parquet</code>. W tej chwili nikt go jeszcze nie widzi, bo nie ma go w logu. Potem powstaje commit numer 1 z akcją <code>add</code> dla tego pliku. Dopiero drugi krok zmienia tabelę.`),
      p(`Stąd bierze się zapis „wszystko albo nic”. Jeśli job padnie po pierwszym kroku, w katalogu zostaje plik, którego nikt nie czyta. Tabela zmienia się w chwili, gdy pojawia się plik commitu. A jeden mały plik albo jest, albo go nie ma. Stanu „w połowie” nie ma.`),
      p(`Tak samo zadziałałby nocny job z poprzedniej części: ${crash.planned.length} pliki danych, a na samym końcu jeden commit z ${crash.planned.length} akcjami <code>add</code>. Job przerwany po dwóch plikach nie zdążyłby zapisać commitu, więc tabela by się nie zmieniła.`),
      h3('UPDATE: plik przepisany w całości'),
      p(`Borys zapłacił. Zmieniamy status zamówienia 2.`),
      sql(`UPDATE orders SET status = 'paid'\nWHERE id = 2;`),
      p(`Zamówienie 2 leży w pliku <code>part-a</code> razem z dwoma innymi. Pliku Parquet nie poprawia się w miejscu, więc Delta robi to tak:`),
      steps(
        `Czyta <code>part-a</code> i zapisuje nowy plik <code>part-c</code> z tymi samymi trzema wierszami. Jeden z nich ma już nowy status.`,
        `Zapisuje commit numer 2 z dwiema akcjami: <code>add</code> dla <code>part-c</code> i <code>remove</code> dla <code>part-a</code>.`
      ),
      plan(`{"remove": {"path": "part-a.parquet"}}\n{"add": {"path": "part-c.parquet",\n         "stats": {"numRecords": 3}}}`, `_delta_log/${logName(2)}, w uproszczeniu`),
      figure(`Ilustracja. Ten sam katalog przed zmianą zamówienia 2 i po niej. Model protokołu bez deletion vectors, nie zapis z prawdziwej tabeli.`, {
        kind: 'stacks',
        columns: [
          {
            label: 'Wersja 1: przed UPDATE',
            layers: filesAt(1).map(f => ({ name: f.path, text: `${rowsWord(f.rows.length)}, na liście` }))
          },
          {
            label: 'Wersja 2: po UPDATE',
            layers: [
              { name: 'part-a', text: `leży w katalogu, zdjęty z listy` },
              ...filesAt(2).map(f => ({ name: f.path, text: `${rowsWord(f.rows.length)}, na liście${f.path === 'part-c' ? ' (nowy plik)' : ''}` }))
            ]
          }
        ]
      }),
      p(`Ten sposób ma w branży potoczną nazwę <b>copy-on-write</b>, czyli „kopiuj przy zapisie”. Żeby zmienić jeden wiersz, kopiujesz cały plik ze zmianą w środku.`),
      p(`Dwa szczegóły są ważniejsze, niż wyglądają. Po pierwsze, obie akcje są w jednym commicie. Czytelnik nigdy nie zobaczy stanu pośredniego z sytuacji 2: widzi albo wersję 1 z plikiem <code>part-a</code>, albo wersję 2 z plikiem <code>part-c</code>. Po drugie, akcja <code>remove</code> niczego nie kasuje z dysku. Plik <code>part-a</code> nadal leży w katalogu. Zmieniło się tylko to, że bieżąca wersja tabeli go nie używa.`),
      h3('DELETE: ten sam schemat'),
      p(`Emil rezygnuje z zamówienia 5.`),
      sql(`DELETE FROM orders WHERE id = 5;`),
      p(`Zamówienie 5 leży w <code>part-b</code> razem z zamówieniem 4. Delta zapisuje nowy plik <code>part-d</code>, w którym jest już tylko zamówienie 4, i commit numer 3: <code>add</code> dla <code>part-d</code>, <code>remove</code> dla <code>part-b</code>.`),
      h3('Cała historia tabeli'),
      table(
        ['Wersja i operacja', 'Akcje w commicie', 'Pliki tabeli', 'Wiersze'],
        commitRows,
        'Ilustracja: model protokołu, nie zapis z prawdziwej tabeli. Bez deletion vectors, nazwy plików skrócone, z akcji pokazane tylko add i remove. „Pliki tabeli” to lista po odtworzeniu logu do tej wersji.'
      ),
      plan(
        `orders/\n  _delta_log/\n    ${commits.map(c => logName(c.version)).join('\n    ')}\n  ${written.map(path => `${path}.parquet   ${filesNow.some(f => f.path === path) ? 'należy do tabeli' : `zdjęty z listy w wersji ${commits.find(c => c.remove.includes(path))!.version}`}`).join('\n  ')}`,
        'Katalog tabeli po czterech commitach'
      ),
      p(`W tej historii widać trzy rzeczy, które zostaną z nami do końca rozdziału.`),
      list(
        `<b>Commit nie przechowuje danych.</b> Zapisuje tylko zmianę listy plików. Dane są w plikach Parquet, a plików Parquet nikt nie zmienia: przybywają nowe.`,
        `<b>Stan tabeli powstaje z odtworzenia logu.</b> Żeby poznać tabelę w wersji N, czytelnik przechodzi commity od 0 do N i składa z akcji listę plików. Dlatego wcześniejszą wersję da się odczytać tak długo, jak długo istnieją jej pliki i jej wpisy w logu. To podstawa time travel z części ${part('time-travel-vacuum')}.`,
        `<b>Usunięcie z tabeli to nie usunięcie z dysku.</b> Po czterech commitach tabela ma ${rowsWord(rowsAt(lastVersion).length)} w ${filesNow.length} plikach, a w katalogu leżą ${written.length} pliki danych. Wiersz Emila nadal jest w <code>part-b</code>, tylko ten plik nie należy już do bieżącej wersji. Kto i kiedy sprząta stare pliki, mówi część ${part('time-travel-vacuum')}.`
      ),
      known(
        'W Snowflake',
        `W Snowflake też nigdy nie widzisz zapisu „w połowie” i też możesz wrócić do wcześniejszego stanu przez Time Travel. Mechanizm jest jednak schowany w usłudze. Tutaj jest jawny: to pliki, które możesz wylistować i przeczytać.`,
        `Analogia kończy się na zasięgu transakcji. W Snowflake jedna transakcja może objąć wiele instrukcji i wiele tabel. Klasyczny commit Delta dotyczy jednej tabeli, bo każda tabela ma własny log. Transakcje na wielu tabelach Databricks opisuje osobno i z dodatkowymi wymaganiami. Wraca do nich część ${part('wybor-platformy')}.`
      ),
      deeper(
        'Co jeszcze jest w commicie',
        `Pierwszy commit zawiera dwie akcje, które nie dotyczą plików danych. <code>protocol</code> mówi, jakie funkcje musi obsługiwać program, który czyta albo pisze tabelę. <code>metaData</code> zawiera schemat i właściwości tabeli. Protokół definiuje też <code>commitInfo</code> (kto i jaką operacją) oraz <code>txn</code>, czyli identyfikator postępu aplikacji, używany na przykład przez streaming.`,
        `Akcja <code>add</code> niesie statystyki pliku: liczbę rekordów, a dla kolumn najmniejszą i największą wartość oraz liczbę wartości NULL. Dzięki nim silnik potrafi pominąć plik bez otwierania go. Wraca to w części ${part('data-skipping-clustering')}.`,
        `Pole <code>dataChange</code> mówi, czy commit zmienił dane, czy tylko ich układ. Akcję <code>remove</code>, która czeka na wygaśnięcie, protokół nazywa tombstone.`
      )
    ]
  },
  {
    id: 'checkpoint-deletion-vectors',
    title: 'Dwa usprawnienia logu: checkpoint i deletion vectors',
    blocks: [
      p(`Log w takiej postaci jest poprawny, ale ma dwa słabe punkty. Czytelnik musi odtwarzać coraz dłuższą historię. A zmiana jednego wiersza przepisuje cały plik. Delta ma na każdy z nich osobny mechanizm.`),
      h3('Problem pierwszy: zeszyt robi się gruby'),
      p(`Wyobraź sobie zeszyt, w którym zapisujesz wszystkie wpłaty i wypłaty z konta. Po kilku latach masz w nim 10 000 wpisów. Za każdym razem, gdy chcesz znać saldo, musisz przejść całą historię od pierwszej strony.`),
      p(`Jest prostszy sposób. Co jakiś czas zapisujesz na osobnej kartce bieżące saldo. Następnym razem zaczynasz od kartki i doliczasz tylko operacje wykonane po niej.`),
      p(`Tabela Delta ma ten sam kłopot. Jeśli job dopisuje do niej dane co kilka minut, po roku log ma dziesiątki tysięcy commitów. Odtwarzanie wszystkich przy każdym zapytaniu trwałoby dłużej niż samo zapytanie.`),
      p(`Delta robi więc to samo co Ty z kartką. Co jakiś czas zapisuje w logu <b>checkpoint</b>: gotowy, już odtworzony stan tabeli w danej wersji. Czytelnik bierze najnowszy checkpoint i doczytuje tylko commity, które powstały po nim.`),
      figure(`Ilustracja. Tabela w wersji ${checkpoint.lastCommit}: ile plików logu czyta czytelnik bez checkpointu i z checkpointem zapisanym w wersji ${checkpoint.checkpointAt}. Numery wersji wymyślone.`, {
        kind: 'stacks',
        columns: [
          {
            label: `Bez checkpointu: ${logFilesWithout} plików do przeczytania`,
            layers: [
              { name: `0–${checkpoint.checkpointAt - 1}`, text: `${checkpoint.checkpointAt} commitów JSON, czytane` },
              { name: `${checkpoint.checkpointAt}–${checkpoint.lastCommit}`, text: `${checkpoint.lastCommit - checkpoint.checkpointAt + 1} commity JSON, czytane` }
            ]
          },
          {
            label: `Z checkpointem: ${logFilesWith} pliki do przeczytania`,
            layers: [
              { name: `0–${checkpoint.checkpointAt - 1}`, text: `${checkpoint.checkpointAt} commitów JSON, pominięte` },
              { name: `${checkpoint.checkpointAt}`, text: `checkpoint: gotowy stan tabeli w wersji ${checkpoint.checkpointAt}, czytany` },
              { name: `${checkpoint.checkpointAt + 1}–${checkpoint.lastCommit}`, text: `${checkpoint.lastCommit - checkpoint.checkpointAt} commity JSON, czytane` }
            ]
          }
        ]
      }),
      p(`W obu przypadkach czytelnik dostaje tę samą tabelę w wersji ${checkpoint.lastCommit}. Checkpoint niczego nie zmienia w danych. To skrót, a nie nowa wersja.`),
      p(`Warto zapamiętać, co jest w checkpoincie, a czego w nim nie ma. Jest stan logu: lista plików tworzących tabelę, schemat i właściwości. Danych nie ma. Saldo zapisane na kartce to jeszcze nie pieniądze.`),
      deeper(
        'Checkpoint od strony technicznej',
        `Klasyczny checkpoint to plik Parquet w <code>_delta_log</code>, nazwany numerem wersji, na przykład <code>${String(checkpoint.checkpointAt).padStart(20, '0')}.checkpoint.parquet</code>. Protokół opisuje go jako komplet akcji odtworzonych do tej wersji włącznie. Nowszy wariant, checkpoint V2, może być zapisany także w JSON.`,
        `Plik <code>_last_checkpoint</code> wskazuje miejsce blisko końca logu. Dzięki niemu czytelnik znajduje świeży checkpoint bez listowania całego katalogu.`,
        `Jak często powstaje checkpoint? Protokół mówi wprost, że czytelnik nie powinien niczego zakładać o ich istnieniu ani częstotliwości. Dokumentacja Databricks podaje, że platforma dobiera ją do rozmiaru danych i obciążenia i może ją zmienić bez zapowiedzi. Liczba typu „co 10 commitów” nie jest więc regułą, na którą warto się powoływać.`,
        `Checkpoint ma też drugą rolę. Po jego zapisaniu Delta może usunąć wpisy logu starsze niż <b>retencja</b> logu, czyli czas ich przechowywania (domyślnie 30 dni). To ogranicza cofanie się do starych wersji. Wraca to w części ${part('time-travel-vacuum')}.`
      ),
      h3('Problem drugi: jeden wiersz, cały plik'),
      p(`W poprzedniej części zmiana statusu jednego zamówienia przepisała plik z ${dvUpdate.copyOnWrite.rewrittenRows} wierszami. Na takiej tabeli to nic. Prawdziwy plik ma często setki megabajtów. Zmieniasz jeden wiersz z miliona, a zapisujesz od nowa wszystkie.`),
      p(`Weź wydrukowaną listę stu zamówień. Gdy jedno z nich jest nieaktualne, nie drukujesz całej listy od nowa. Przyklejasz karteczkę „pozycja 37 nie obowiązuje”, a poprawioną pozycję drukujesz na osobnej kartce.`),
      p(`Tak działają <b>deletion vectors</b>. Plik danych zostaje na miejscu. Obok niego Delta zapisuje wektor: listę wierszy tego pliku, które już nie obowiązują. Czytelnik czyta plik i pomija wiersze wskazane przez wektor.`),
      figure(`Ilustracja. Ta sama zmiana statusu zamówienia 2 na dwa sposoby. Model według protokołu Delta, nie zapis z prawdziwej tabeli.`, {
        kind: 'stacks',
        columns: [
          {
            label: `Bez deletion vectors: zapisane ${rowsWord(dvUpdate.copyOnWrite.rewrittenRows)}`,
            layers: [
              { name: dvUpdate.copyOnWrite.removed, text: 'zdjęty z listy' },
              { name: 'part-c', text: `nowy plik: ${rowsWord(dvUpdate.copyOnWrite.rewrittenRows)}, w tym jeden zmieniony` }
            ]
          },
          {
            label: `Z deletion vectors: zapisany ${rowsWord(dvUpdate.withVectors.newFileRows)}`,
            layers: [
              { name: dvUpdate.withVectors.keptFile, text: 'zostaje na liście, bez zmian' },
              { name: 'wektor', text: `stary wiersz zamówienia ${dvUpdate.withVectors.invalidatedIds.join(', ')} nie obowiązuje` },
              { name: 'part-c', text: `nowy plik: ${rowsWord(dvUpdate.withVectors.newFileRows)}, zamówienie 2 po zmianie` }
            ]
          }
        ]
      }),
      p(`Wektor potrafi tylko unieważnić wiersz. Nowej wartości w nim nie ma. Tak go definiuje protokół Delta. Dlatego dwie operacje wyglądają inaczej.`),
      list(
        `<b>DELETE</b> kończy się na wektorze. Wiersz jest unieważniony i nic więcej nie trzeba zapisywać.`,
        `<b>UPDATE</b> robi dwie rzeczy: unieważnia starą wersję wiersza i zapisuje nową do nowego pliku danych.`
      ),
      p(`Deletion vectors to opcja tabeli, a nie zachowanie każdej tabeli Delta. Zanim założysz, że zmiana wiersza jest tania, sprawdź, czy tabela ma je włączone. Dlatego w dalszych częściach wraca zastrzeżenie „bez deletion vectors”.`),
      h3('Cena deletion vectors'),
      p(`Nic nie jest za darmo. Zapis jest tańszy, ale czytelnik przy każdym odczycie musi nałożyć wektory na pliki. A unieważnione wiersze fizycznie nadal leżą w starym pliku. Znikają dopiero wtedy, gdy plik zostanie przepisany.`),
      p(`Ma to znaczenie, gdy dane muszą zniknąć naprawdę, na przykład po żądaniu usunięcia danych osobowych. Potrzebne są wtedy dwa kroki: przepisać pliki z unieważnionymi wierszami, a potem fizycznie usunąć stare pliki z magazynu. Sama zmiana w tabeli tego nie załatwia.`),
      deeper(
        'Jak fizycznie usunąć unieważnione wiersze',
        `Kompaktowanie plików z części ${part('male-pliki-optimize')} (polecenie OPTIMIZE i mechanizm auto compaction) może przy okazji przepisać plik z unieważnionymi wierszami. Dokumentacja Databricks zastrzega jednak, że tego nie gwarantuje: plik, który nie jest kandydatem do kompaktowania, zostaje bez zmian.`,
        `Gdy dane muszą zniknąć, kolejność jest taka. Najpierw <code>REORG TABLE … APPLY (PURGE)</code>, który przepisuje wszystkie pliki z unieważnionymi wierszami. Potem VACUUM z części ${part('time-travel-vacuum')}, bo stare pliki leżą w magazynie, dopóki ich nie usunie.`
      ),
      deeper(
        'Deletion vectors: zakres i nazwy',
        `Dla tabel Delta deletion vectors trzeba włączyć jawnie, chyba że ustawienie workspace'u, czyli środowiska pracy z części ${part('control-compute-storage')}, robi to dla nowych tabel. Dokumentacja zaznacza, że ustawienia domyślne różnią się między regionami. Nie zakładaj więc, że są włączone wszędzie.`,
        `Według dokumentacji Databricks deletion vectors przyspieszają DELETE, UPDATE i MERGE. Minimalne wersje Databricks Runtime są w tabeli wersji w części ${part('wybor-platformy')}.`,
        `Ten sposób pracy bywa nazywany merge-on-read, czyli „scalaj przy odczycie”, w odróżnieniu od copy-on-write. Obie nazwy są potoczne. Dokumentacja Delta Lake i Databricks ich nie używa: mówi o przepisywaniu pliku i o deletion vectors.`
      )
    ]
  }
];
