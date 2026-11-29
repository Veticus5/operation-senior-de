import { deeper, figure, h3, known, list, p, sql, table, tables, warn } from '../blocks';
import type { KbSection } from '../types';
import { commits, extraGb, lastVersion, part, retention, retentionCost, rewrittenPerDayGb, rowsAt, travelDays, vacuumedOn, versionStatus } from './example';

/** Część 8: historia danych. Wersje, time travel, RESTORE, VACUUM, retencja i jej koszt. */

const travelRows = commits.map(c => [
  `${c.version} (dzień ${c.day})`,
  versionStatus(c.version, travelDays.mid, false),
  versionStatus(c.version, travelDays.mid, true),
  versionStatus(c.version, travelDays.late, false)
]);
const restored = rowsAt(1);
const costRow = (days: number) => [`${days} dni`, `${extraGb(days)} GB`, `${retentionCost.tableGb + extraGb(days)} GB`];

export const history: KbSection[] = [
  {
    id: 'time-travel-vacuum',
    title: 'Historia tabeli: time travel, RESTORE i VACUUM',
    blocks: [
      p(`Ktoś uruchomił zły <code>DELETE</code> i z tabeli zniknęły zamówienia, które miały zostać. W Snowflake sięgasz wtedy po Time Travel. W tabeli Delta też możesz, a po części ${part('log-transakcyjny')} wiesz już dlaczego: stare pliki nadal leżą w katalogu, a log pamięta, które z nich tworzyły każdą wersję.`),
      h3('Wersje wynikają z budowy logu'),
      p(`Wersjonowanie nie jest w Delta Lake osobną funkcją, którą się włącza. Każdy commit to nowa wersja tabeli, a commit niczego nie kasuje z dysku. Odczyt wcześniejszej wersji to po prostu odtworzenie logu do wybranego numeru zamiast do końca. Nazywa się to <b>time travel</b>.`),
      sql(`DESCRIBE HISTORY orders;\n\nSELECT * FROM orders\n  VERSION AS OF 1;\n\nRESTORE TABLE orders\n  TO VERSION AS OF 1;`),
      list(
        `<code>DESCRIBE HISTORY</code> pokazuje, kto, kiedy i jaką operacją utworzył każdą wersję. To pierwsze miejsce, w które zaglądasz po pytaniu „kto to zepsuł”.`,
        `<code>VERSION AS OF</code> czyta tabelę w stanie z wybranego commitu. Zamiast numeru wersji można podać datę: <code>TIMESTAMP AS OF</code>.`,
        `<code>RESTORE</code> przywraca stan wybranej wersji. Wymaga uprawnienia do modyfikacji tabeli.`
      ),
      tables(`Wynik zapytania z VERSION AS OF 1. Zamówienie Emila, usunięte w wersji 3, znów jest widoczne, a zamówienie Borysa ma status sprzed zmiany. Dane wymyślone.`, {
        name: 'orders, wersja 1',
        key: ['id'],
        columns: ['id', 'customer', 'status', 'amount'],
        rows: restored.map(r => [String(r.id), r.customer, r.status, String(r.amount)])
      }),
      p(`RESTORE nie cofa zeszytu o kilka stron. Dopisuje nową stronę: commit, po którym lista plików jest taka sama jak w wybranej wersji. Historia nie znika. Pomyłka i jej cofnięcie zostają w logu i każdy może je zobaczyć w <code>DESCRIBE HISTORY</code>.`),
      h3('Dlaczego nie da się trzymać historii bez końca'),
      p(`Skoro nic nie znika, historia wygląda na darmową. Nie jest. Każdy plik zdjęty z listy nadal zajmuje miejsce w magazynie, a za miejsce się płaci.`),
      p(`Policzmy to na prostym przykładzie. Tabela ma ${retentionCost.tableGb} GB. Nocny job codziennie zmienia wiersze w plikach, które razem mają ${rewrittenPerDayGb} GB. Zapisuje więc ${rewrittenPerDayGb} GB nowych plików, a ${rewrittenPerDayGb} GB starych zdejmuje z listy. Tabela dalej ma ${retentionCost.tableGb} GB, ale w magazynie z każdym dniem przybywa ${rewrittenPerDayGb} GB starych plików.`),
      table(
        ['Jak długo trzymasz stare pliki', 'Stare pliki w magazynie', 'Razem z bieżącą wersją'],
        [costRow(retention.fileDays), costRow(retention.logDays)],
        'Ilustracja: arytmetyka na wymyślonych liczbach, nie pomiar. Zakłada, że job co dzień przepisuje pliki o tej samej łącznej wielkości.'
      ),
      p(`Im dłuższe okno cofania, tym większy rachunek za magazyn. Dlatego stare pliki trzeba kiedyś usuwać i dlatego okno cofania jest decyzją projektową, a nie stałą.`),
      h3('VACUUM: fizyczne usuwanie starych plików'),
      p(`Stare pliki usuwa polecenie <code>VACUUM</code>. Kasuje z magazynu pliki, których bieżąca wersja już nie używa i które dostały w logu akcję <code>remove</code> dawniej niż próg retencji. Wiek liczy się od tej akcji, a nie od daty utworzenia pliku. Plików logu VACUUM nie rusza.`),
      p(`Dopiero VACUUM usuwa dane naprawdę. Do tej chwili wiersz Emila, skasowany z tabeli w wersji 3, fizycznie leży w pliku <code>part-b</code>.`),
      h3('Dwie retencje'),
      p(`Żeby odczytać starszą wersję, potrzebne są dwie rzeczy naraz: jej wpis w logu i jej pliki danych. Każda ma własny czas przechowywania, czyli <b>retencję</b>.`),
      list(
        `<b>Pliki danych zdjęte z listy</b>: domyślnie ${retention.fileDays} dni. Sprząta VACUUM, gdy ktoś go uruchomi.`,
        `<b>Wpisy logu</b>: domyślnie ${retention.logDays} dni. Sprząta Delta, automatycznie po zapisie checkpointu z części ${part('checkpoint-deletion-vectors')}. VACUUM nie ma na to wpływu.`
      ),
      p(`Weźmy tabelę <code>orders</code>. Jej cztery commity powstały w dniach od 0 do ${commits[lastVersion].day}. Pytamy o stare wersje dwa razy: dnia ${travelDays.mid} i dnia ${travelDays.late}.`),
      figure(`Ilustracja. Oś czasu tabeli orders. Wyróżniona jest wersja bieżąca. Dni wymyślone.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Oś czasu',
            steps: [
              ...commits.map(c => ({ name: `Dzień ${c.day}`, where: `wersja ${c.version}: ${c.operation}`, hot: c.version === lastVersion })),
              { name: `Dzień ${travelDays.mid}`, where: 'pierwsze pytanie o stare wersje', hot: false },
              { name: `Dzień ${travelDays.late}`, where: 'drugie pytanie', hot: false }
            ]
          }
        ]
      }),
      table(
        ['Wersja', `Dzień ${travelDays.mid}, bez VACUUM`, `Dzień ${travelDays.mid}, po VACUUM`, `Dzień ${travelDays.late}`],
        travelRows,
        `Ilustracja na wartościach domyślnych. Uproszczenia: plik kwalifikuje się do usunięcia, gdy od akcji remove minęło co najmniej ${retention.fileDays} dni, a wpisy logu starsze niż ${retention.logDays} dni znikają od razu. Dnia ${travelDays.early} wszystkie wersje są jeszcze dostępne.`
      ),
      list(
        `<b>Poza oknem.</b> Pliki jeszcze leżą, ale co najmniej jeden z nich został zdjęty z listy ${retention.fileDays} dni temu albo dawniej, więc VACUUM może go skasować w każdej chwili. Nowsze wersje Databricks Runtime blokują takie zapytanie (numery w tabeli wersji w części ${part('wybor-platformy')}). Tam, gdzie blokady nie ma, odczyt może zadziałać do pierwszego VACUUM, więc nie wolno na nim polegać.`,
        `<b>Pliki usunięte.</b> VACUUM skasował plik <code>${vacuumedOn(travelDays.mid).join(', ')}</code>, którego potrzebują wersje 0 i 1. Wpis w logu jest, ale nie ma czego czytać.`,
        `<b>Log usunięty.</b> Wpis przekroczył retencję logu. Tej wersji nie da się odtworzyć nawet wtedy, gdy nikt nie uruchomił VACUUM. W rzeczywistości log jest sprzątany po zapisie checkpointu, więc wpis nie znika dokładnie ${retention.logDays}. dnia. Nie warto niczego planować na ten dzień.`,
        `<b>Bieżąca.</b> VACUUM nigdy nie usuwa plików bieżącej wersji. Nie ginie też razem ze starymi wpisami logu, bo jej stan jest zapisany w checkpoincie.`
      ),
      p(`Time travel służy więc do naprawy świeżej pomyłki i do audytu ostatnich dni. Nie jest kopią zapasową. Dokumentacja Databricks mówi to wprost: nie używaj historii tabeli jako długoterminowego backupu.`),
      p(`Żeby cofać się na przykład o 30 dni, obie retencje muszą na to pozwalać. I trzeba się zgodzić na koszt z tabeli wyżej.`),
      known(
        'W Snowflake',
        `Time Travel w Snowflake ma domyślnie 1 dzień retencji, a w edycji Enterprise do 90 dni dla trwałych tabel. Po nim działa Fail-safe: 7 dni, w których dane może odzyskać tylko Snowflake. W Delcie tę samą rolę pełnią stare pliki i log: <code>VERSION AS OF</code>, <code>RESTORE</code>, a dla skasowanej tabeli managed <code>UNDROP</code>.`,
        `Analogia kończy się w trzech miejscach. W Snowflake ustawiasz jedną liczbę, a tu są dwie retencje. Tam sprząta usługa, a tu VACUUM musi ktoś uruchomić: Ty albo predictive optimization na tabelach managed (część ${part('male-pliki-optimize')}). I nie ma odpowiednika Fail-safe: po VACUUM pliki znikają naprawdę.`
      ),
      warn(
        'Retencja krótsza niż 7 dni',
        `Polecenie <code>VACUUM orders RETAIN 0 HOURS</code> wymaga wyłączenia zabezpieczenia. Ryzyko jest konkretne: VACUUM skasuje pliki, których potrzebuje długo działający odczyt, albo niezatwierdzone jeszcze pliki trwającego zapisu.`
      ),
      warn(
        'Własne pliki w katalogu tabeli',
        `VACUUM w trybie domyślnym usuwa też z katalogu tabeli pliki, którymi Delta nie zarządza. Pomija tylko katalogi o nazwach zaczynających się od <code>_</code> albo kropki. Nie trzymaj więc w katalogu tabeli własnych plików. Dla checkpointów streamingu (część ${part('change-data-feed')}) dokumentacja zaleca nazwę w rodzaju <code>_checkpoints</code>.`
      ),
      deeper(
        'Nazwy właściwości i skróty',
        `Retencję plików zdjętych z listy ustawia właściwość tabeli <code>delta.deletedFileRetentionDuration</code>, a retencję logu właściwość <code>delta.logRetentionDuration</code>. Dokumentacja opisuje sprzątanie logu jako automatyczne i asynchroniczne.`,
        `Wersję można też wskazać skrótem w nazwie tabeli: <code>orders@v1</code>.`
      ),
      deeper(
        'VACUUM FULL i LITE',
        `VACUUM ma dwa tryby. <b>FULL</b> (domyślny) listuje cały katalog tabeli i porównuje go z logiem. Usuwa więc także pliki, których log nigdy nie znał, o ile są starsze niż próg retencji. Tak znikają dwa osierocone pliki po przerwanym jobie z części ${part('katalog-plikow')}.`,
        `<b>LITE</b> katalogu nie listuje. Bierze z logu pliki, które wypadły z okna retencji. Jest tańszy, ale plików, których nie ma w logu, nie usunie: dokumentacja podaje jako przykład pliki po przerwanej transakcji. Wymaga też, żeby w okresie retencji logu udał się co najmniej jeden VACUUM.`,
        `Nowsze wersje Databricks Runtime pilnują też, żeby retencja logu nie była krótsza niż retencja plików. Numery wersji są w tabeli w części ${part('wybor-platformy')}.`
      )
    ]
  }
];
