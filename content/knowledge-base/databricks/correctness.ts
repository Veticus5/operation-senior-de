import { deeper, figure, h3, known, list, p, python, sql, steps, table, tables, warn } from '../blocks';
import type { KbMiniTable, KbSection } from '../types';
import { conflicts, lastVersion, merge, mergeFirst, mergeSecond, onlyInTarget, part, schema, schemaOutcome, type CustomerRow } from './example';

/** Części 5–7: poprawność i bezpieczeństwo operacji. ACID, równoległe zapisy, MERGE, schemat. */

const day = (n: number) => `2026-11-${String(n).padStart(2, '0')}`;
const customers = (name: string, rows: CustomerRow[]): KbMiniTable => ({
  name,
  key: ['id'],
  columns: ['id', 'name', 'tier', 'updated_at'],
  rows: rows.map(r => [String(r.id), r.name, r.tier, day(r.updatedAt)])
});
const mergeRows = mergeFirst.rows.map(r => [String(r.id), r.name, r.tag === 'bez zmian' ? r.tier : `<b>${r.tier}</b>`, r.tag === 'zmieniony' ? `zmieniony, było: ${r.was}` : r.tag]);
const schemaRows = schema.batches.flatMap(batch =>
  schema.modes.map(mode => {
    const r = schemaOutcome(batch.columns, mode.evolve);
    return [batch.label, mode.label, r.ok ? 'Zapis przechodzi' : '<b>Zapis odrzucony</b>', String(r.columns.length)];
  })
);
const next = lastVersion + 1;

export const correctness: KbSection[] = [
  {
    id: 'rownolegle-zapisy',
    title: 'ACID w praktyce i dwóch piszących naraz',
    blocks: [
      p(`Skrót ACID znasz z baz i hurtowni: cztery litery, które mówią, czego wolno oczekiwać od transakcji. Warto sprawdzić, skąd każda z nich bierze się w tabeli Delta. Wtedy ACID przestaje być hasłem, a staje się listą konkretnych mechanizmów.`),
      table(
        ['Litera', 'Co obiecuje', 'Skąd się bierze w tabeli Delta'],
        [
          ['<b>A</b>tomicity', 'Wszystko albo nic', `Zmiana wchodzi jednym plikiem commitu. Nie ma stanu „w połowie” (część ${part('log-transakcyjny')})`],
          ['<b>C</b>onsistency', 'Dane zgodne z regułami tabeli', `Przed commitem Delta sprawdza między innymi, czy dane pasują do schematu tabeli (część ${part('schemat')})`],
          ['<b>I</b>solation', 'Równoległe operacje sobie nie przeszkadzają', 'Czytelnik pracuje na jednej wersji tabeli. Piszących sprawdza się w chwili commitu (ta część)'],
          ['<b>D</b>urability', 'Zatwierdzone nie znika', 'Commit i pliki danych leżą w object storage, więc są tak trwałe jak ten magazyn']
        ],
        'Przełożenie liter na mechanizmy to uproszczenie, a nie cytat z dokumentacji. Klasycznie są to gwarancje dla jednej tabeli, bo każda tabela ma własny log.'
      ),
      p(`Trzy litery wynikają z prostych mechanizmów, które już znasz albo zaraz poznasz. Najwięcej uwagi wymaga I, czyli izolacja. Ma dwie połowy: czytających i piszących.`),
      h3('Czytający: zawsze jedna wersja'),
      p(`Zapytanie, które zaczyna czytać tabelę w wersji ${lastVersion}, do końca widzi wersję ${lastVersion}. Jeśli w trakcie ktoś zapisze commit ${next}, czytelnik tego nie zauważy. Ma już swoją listę plików, a tych plików nikt w tym czasie nie zmienia.`),
      p(`Taki odczyt nazywa się <b>snapshot isolation</b>: zapytanie pracuje na migawce, czyli jednej, zamrożonej wersji tabeli. Wniosek praktyczny: równoległy zapis ani OPTIMIZE nie blokują czytających.`),
      h3('Piszący: dwa joby naraz'),
      p(`Z piszącymi jest trudniej. Dwa joby chcą zmienić tabelę w tym samym czasie. W hurtowni kolejność ustala usługa: zakłada blokady albo ustawia transakcje w kolejce. Tabela Delta to pliki w magazynie. W modelu pokazanym niżej nikt nie blokuje tabeli na czas pracy piszącego.`),
      p(`Wróćmy do zeszytu. Dwie osoby chcą dopisać kolejną stronę. Każda przygotowuje swoją na brudno, osobno, nie pytając drugiej o zgodę. Zeszyt ma jedną zasadę: stronę o danym numerze można wpisać tylko raz.`),
      p(`Kto pierwszy wpisze stronę ${next}, wygrywa. Druga osoba zagląda, co na tej stronie jest, i zadaje sobie jedno pytanie: czy pierwszy zmienił coś, na czym się oparłam? Jeśli nie, wpisuje swoją stronę pod numerem ${next + 1}. Jeśli tak, jej brudnopis jest nieaktualny i musi zacząć od nowa.`),
      p(`Ten sposób nazywa się <b>optimistic concurrency control</b>. Optymistyczny, bo zakłada, że konflikty są rzadkie. Nikt nikogo nie blokuje, a kolizję sprawdza się dopiero na końcu.`),
      figure(`Ilustracja. Dwa joby piszą do tej samej tabeli. Do chwili commitu żaden nie wie o drugim. Wyróżniony krok to próba zajęcia tego samego numeru commitu: A zdążył pierwszy.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Job A',
            steps: [
              { name: 'Odczyt', where: `wersja ${lastVersion}`, hot: false },
              { name: 'Zapis plików', where: 'nikt ich nie widzi', hot: false },
              { name: 'Commit', where: `zapisuje numer ${next}`, hot: true }
            ]
          },
          {
            label: 'Job B',
            steps: [
              { name: 'Odczyt', where: `wersja ${lastVersion}`, hot: false },
              { name: 'Zapis plików', where: 'nikt ich nie widzi', hot: false },
              { name: 'Commit', where: `numer ${next} jest zajęty`, hot: true }
            ]
          }
        ]
      }),
      steps(
        `Oba joby czytają tabelę w wersji ${lastVersion}. Każdy zapamiętuje, które pliki przeczytał.`,
        `Oba zapisują nowe pliki Parquet do katalogu tabeli. Bez commitu nikt ich nie widzi.`,
        `Job A pierwszy zapisuje commit numer ${next}.`,
        `Job B też próbuje zapisać commit numer ${next}, ale taki plik już istnieje. Protokół zabrania nadpisania wpisu w logu, więc B musi sprawdzić, co zrobił A.`
      ),
      h3('Kiedy jest konflikt, a kiedy nie'),
      p(`Wynik zależy od jednego pytania: czy B oparł się na czymś, co A właśnie zmienił? Cztery typowe pary operacji:`),
      table(
        ['Job A i job B', 'Co B przeczytał, a A zmienił', 'Wynik'],
        conflicts.map(c => [c.pair, c.overlap, c.result]),
        'Według tabeli konfliktów z dokumentacji Databricks, przy ustawieniach domyślnych. Wyjątki i warunki są w ramkach niżej.'
      ),
      p(`Dopisanie, które nie czyta tabeli docelowej, nazywa się <b>blind append</b>, czyli dopisanie „na ślepo”. To zwykły INSERT albo zapis w trybie append, bez podzapytania i bez warunku, który odwołuje się do tej tabeli. Dwa takie dopisania nie wchodzą sobie w drogę. B widzi, że A tylko dodał pliki, i zapisuje swój commit pod kolejnym numerem, bez powtarzania pracy.`),
      p(`Dwa UPDATE na tym samym pliku to inna sytuacja. B policzył wynik na pliku, którego już nie ma na liście. Jego commit kończy się wyjątkiem z rodziny <code>Concurrent…Exception</code> i operację trzeba ponowić od odczytu.`),
      p(`Ważne jest to, co się nie stało: nic nie zapisało się w połowie. Pliki joba B po prostu nie trafiły na listę. Przegrany dostaje błąd, a nie uszkodzoną tabelę.`),
      h3('Co z tym zrobić w praktyce'),
      list(
        `<b>Ponawiaj.</b> Wyjątek konfliktu to normalna sytuacja, a nie awaria. Job, który zmienia współdzieloną tabelę, powinien umieć powtórzyć operację od odczytu.`,
        `<b>Rozdziel piszących.</b> Konfliktów jest mniej, gdy joby pracują na różnych plikach. Dokumentacja Delta Lake zaleca wtedy podział tabeli na partycje, czyli osobne katalogi plików (część ${part('data-skipping-clustering')}), i warunek, który wskazuje jedną partycję. Na Databricks tabela bez partycji może dostać sprawdzanie na poziomie wierszy, opisane w ramce niżej.`,
        `<b>Nie zmieniaj schematu w trakcie ładowania.</b> Zmiana metadanych potrafi wywrócić wszystkie równoległe zapisy.`,
        `<b>Planuj OPTIMIZE.</b> Sklejanie plików z części ${part('male-pliki-optimize')} też jest piszącym i może wejść w konflikt z jobem ładującym.`
      ),
      known(
        'W Snowflake',
        `W Snowflake kolejność równoległych zapisów ustala usługa i zwykle nie trafia to do Twojego kodu. Dokumentacja podaje dla tabel jeden poziom izolacji: READ COMMITTED.`,
        `Analogia kończy się na tym, kto obsługuje kolizję. W tabeli Delta przegrany piszący dostaje wyjątek, a ponowienie jest sprawą joba. Dlatego przy projektowaniu pipeline'u pytasz, które joby piszą do tej samej tabeli i czy mogą trafić w te same pliki. W hurtowni rzadko trzeba było o to pytać.`
      ),
      deeper(
        'Kto pilnuje, że numer dostaje tylko jeden piszący',
        `Kroki wyżej są ilustracją protokołu, a nie opisem konkretnej instalacji. Zakładają jedno: plik commitu o danym numerze uda się utworzyć tylko jednemu piszącemu. Dokumentacja Delta Lake nazywa ten wymóg mutual exclusion i zaznacza, że nie każdy magazyn spełnia go sam.`,
        `Dla Azure i GCS open source'owy Delta Lake podaje wbudowane wsparcie zapisów z wielu klastrów. Dla S3 domyślna konfiguracja wymaga, żeby zapisy szły z jednego drivera Sparka (procesu, który steruje jednym klastrem), a wariant dla wielu klastrów używa dodatkowej usługi (DynamoDB), która daje brakujące wykluczanie. To zakres Delta Lake poza Databricks. Jak Databricks rozstrzyga commity u siebie, ten rozdział nie opisuje.`,
        `Zdanie „Delta nie ma blokad ani żadnego serwera” jest więc za mocne. Prawdziwe jest węższe: piszący nie blokują się nawzajem na czas pracy, a spór rozstrzyga się w chwili commitu.`
      ),
      deeper(
        'Row-level concurrency: konflikt na poziomie wierszy',
        `Sprawdzanie na poziomie plików bywa zbyt ostrożne. Dwa joby zmieniają różne wiersze, które akurat leżą w jednym pliku, i jeden z nich przegrywa. Na Databricks tabela może mieć <b>row-level concurrency</b>: konflikt jest wtedy sprawdzany na poziomie wierszy, a platforma sama rozstrzyga zapisy do różnych wierszy tego samego pliku. Tak działa trzeci wiersz tabeli wyżej.`,
        `Warunki: odpowiednio nowy Databricks Runtime (tabela wersji w części ${part('wybor-platformy')}), włączone deletion vectors i tabela bez partycjonowania.`,
        `Konfliktów jest mniej, ale nie znikają. Zmiana tego samego wiersza nadal może skończyć się konfliktem. Zależy to od pary operacji i poziomu izolacji: według tabeli z dokumentacji dwa UPDATE na tym samym wierszu mogą wejść w konflikt na obu poziomach, a INSERT z UPDATE tylko na poziomie Serializable.`,
        `Przy warunkach na typach złożonych, wyrażeniach niedeterministycznych i podzapytaniach wracają reguły na poziomie plików. Wykrywanie na poziomie wierszy wydłuża też zapis.`
      ),
      deeper(
        'Dwa poziomy izolacji zapisu',
        `Zapis ma na Databricks dwa poziomy, ustawiane właściwością tabeli <code>delta.isolationLevel</code>. <b>WriteSerializable</b> jest domyślny i słabszy. <b>Serializable</b> jest najmocniejszy.`,
        `Tabela konfliktów wyżej opisuje poziom domyślny. Różnicę widać na jej ostatnim wierszu: na poziomie Serializable para INSERT i UPDATE może wejść w konflikt i wtedy przegrywa UPDATE, a nie INSERT.`,
        `OPTIMIZE też podlega tym regułom. Według dokumentacji Databricks może wejść w konflikt z UPDATE, DELETE i MERGE, chyba że tabela ma deletion vectors, a OPTIMIZE nie używa <code>ZORDER BY</code>.`
      ),
      warn(
        '„INSERT nigdy nie wchodzi w konflikt” to za duży skrót',
        `W tabeli konfliktów „INSERT” oznacza blind append. INSERT z podzapytaniem do tej samej tabeli czyta ją, więc podlega tym samym ograniczeniom co MERGE.`,
        `Na poziomie Serializable blind append może wejść w konflikt z równoległym UPDATE, DELETE albo MERGE.`,
        `Zmiana metadanych w trakcie zapisu może wywrócić wszystkie równoległe zapisy, także INSERT. Chodzi o <code>ALTER TABLE</code>, zmianę właściwości tabeli, zapis, który zmienia schemat, i aktualizację protokołu tabeli.`,
        `Tabele z kolumnami identity nie obsługują równoległych transakcji. Dokumentacja mówi to wprost.`
      ),
      h3('Głębiej: jak czytać wyjątki konfliktu'),
      table(
        ['Wyjątek', 'Co się stało'],
        [
          ['<code>ConcurrentAppendException</code>', 'Ktoś dodał pliki tam, skąd Twoja operacja czytała'],
          ['<code>ConcurrentDeleteReadException</code>', 'Ktoś usunął plik, który przeczytałeś'],
          ['<code>ConcurrentDeleteDeleteException</code>', 'Ktoś usunął plik, który Ty też usuwasz. Przykład: dwa kompaktowania naraz'],
          ['<code>MetadataChangedException</code>', 'W trakcie zmienił się schemat albo właściwości tabeli'],
          ['<code>ProtocolChangedException</code>', 'Tabela przeszła na nowszy protokół albo kilka jobów tworzy ją jednocześnie'],
          ['<code>ConcurrentTransactionException</code>', `Dwa zapytania streamingowe używają tego samego checkpointu streamingu (część ${part('change-data-feed')}). To błąd konfiguracji, nie pech`]
        ],
        'Nazwy wyjątków według dokumentacji Delta Lake. Dokładne reguły zależą od wersji Databricks Runtime i funkcji włączonych na tabeli.'
      )
    ]
  },
  {
    id: 'merge',
    title: 'MERGE i idempotencja: paczka zmian, którą można powtórzyć',
    blocks: [
      p(`Codziennie z systemu źródłowego przychodzi paczka zmian: klienci zmienieni i nowi. Zmienionych trzeba zaktualizować, nowych dopisać.`),
      p(`Można to zrobić dwoma poleceniami, UPDATE i INSERT. Ale to dwa commity, a między nimi chwila, w której tabela jest zaktualizowana tylko w połowie. <code>MERGE</code> robi obie rzeczy jednym poleceniem i jednym commitem.`),
      known(
        'W dbt',
        `To polecenie już znasz, tylko nie zawsze je widać. Model incremental ze strategią <code>merge</code> i ustawionym <code>unique_key</code> aktualizuje istniejące wiersze i dopisuje nowe. dbt generuje wtedy instrukcję MERGE za Ciebie, z kluczem w warunku <code>ON</code>.`,
        `Analogia kończy się na tym, co zostaje po Twojej stronie. Deduplikację paczki, warunek kolejności i bezpieczne powtórki musisz zaprojektować sam, w dbt czy poza nim. O tym jest ta część.`
      ),
      h3('Jak MERGE dzieli wiersze'),
      tables(`Cel i źródło. Paczka zmienia dwóch klientów (2 i 4) i przynosi jednego nowego (5). Dane wymyślone.`, customers('customers (cel)', merge.target), customers('updates (źródło)', merge.source)),
      sql(`MERGE INTO customers AS t\nUSING updates AS s\nON t.id = s.id\nWHEN MATCHED\n  AND s.updated_at > t.updated_at\n  THEN UPDATE SET *\nWHEN NOT MATCHED\n  THEN INSERT *`, 'MERGE po kluczu id'),
      p(`MERGE dopasowuje wiersze źródła, czyli paczki, do tabeli docelowej po warunku <code>ON</code>. Wiersze rozpadają się na trzy grupy.`),
      list(
        `<b>Są w obu tabelach</b> (<code>WHEN MATCHED</code>): Borys i Daria. Dostają nowe wartości. <code>SET *</code> przepisuje wszystkie kolumny o tych samych nazwach.`,
        `<b>Są tylko w źródle</b> (<code>WHEN NOT MATCHED</code>, pełna nazwa: <code>WHEN NOT MATCHED BY TARGET</code>): Emil. Zostaje wstawiony.`,
        `<b>Są tylko w celu</b>: ${onlyInTarget.join(' i ')}. To polecenie ich nie rusza.`
      ),
      table(['id', 'name', 'tier', 'Co się stało'], mergeRows, 'Ilustracja: wynik wyliczony z reguł klauzul, bez wykonywania SQL.'),
      p(`Dodatkowy warunek po <code>AND</code> pilnuje kolejności. Paczki potrafią przyjść nie po kolei i wtedy starsza wersja wiersza nadpisałaby nowszą. Warunek <code>s.updated_at &gt; t.updated_at</code> na to nie pozwala: zmiana wchodzi tylko wtedy, gdy jest nowsza niż to, co już leży w tabeli.`),
      h3('Ta sama paczka drugi raz'),
      p(`Joby padają i są ponawiane. Ta sama paczka może więc trafić do tabeli dwa razy. Co się wtedy stanie?`),
      table(
        ['Uruchomienie', 'Zmienione wiersze', 'Wstawione wiersze'],
        [
          ['Pierwsze', String(mergeFirst.updated), String(mergeFirst.inserted)],
          ['Drugie, ta sama paczka', String(mergeSecond.updated), String(mergeSecond.inserted)]
        ],
        'Ilustracja: model tych samych reguł klauzul zastosowany dwa razy z rzędu.'
      ),
      p(`Druga próba niczego nie zmienia. Emil już jest w tabeli, więc tym razem pasuje do warunku <code>ON</code> i nie zostaje wstawiony ponownie. Borys i Daria mają już datę z paczki, więc warunek kolejności ich pomija.`),
      p(`Ładowanie, które można bezpiecznie powtórzyć, nazywa się <b>idempotentnym</b>: druga próba zostawia tabelę w tym samym stanie co pierwsza. Sam MERGE tego nie gwarantuje. W przykładzie zadziałało, bo spełnione są cztery warunki naraz.`),
      list(
        `<b>Klucz w <code>ON</code> jest stały i nigdy nie jest NULL.</b> Powtórka trafia wtedy w te same wiersze. Gdy klucz się zmienia, powtórka wstawi nowy wiersz, zamiast zaktualizować stary. A NULL nie jest równy niczemu, także drugiemu NULL, więc wiersz bez klucza nigdy nie zostanie dopasowany i każda powtórka wstawi go jeszcze raz.`,
        `<b>Źródło i cel mają najwyżej jeden wiersz na klucz.</b> Deduplikacja musi przy tym za każdym razem wybierać ten sam wiersz, o czym niżej.`,
        `<b>Przypisania nie zależą od tego, ile razy się wykonają.</b> <code>SET tier = s.tier</code> wstawia wartość ze źródła, więc powtórka niczego nie zmienia. Licznik w rodzaju <code>SET visits = t.visits + 1</code> przy każdej powtórce doda kolejne 1.`,
        `<b>Warunek kolejności odrzuca to, co już zastosowane.</b> Przy <code>s.updated_at &gt; t.updated_at</code> powtórzona paczka nie jest nowsza od celu, więc dopasowane wiersze zostają bez zmian.`
      ),
      p(`Te warunki to rozumowanie projektowe, a nie cytat z dokumentacji. Dokumentacja MERGE o powtórkach nie mówi.`),
      h3('Duplikaty w źródle'),
      p(`Źródło musi być jednoznaczne: najwyżej jeden wiersz na klucz. Gdy nie jest, możliwe są trzy przypadki i każdy kończy się inaczej.`),
      list(
        `<b>Dwa wiersze źródła pasują do jednego wiersza celu, a klauzula go zmienia.</b> Dodajmy do paczki drugi wiersz dla <code>id = ${merge.duplicate.id}</code>, tym razem z poziomem ${merge.duplicate.tier}. Nie wiadomo, który ma wygrać, a Delta nie zgaduje. MERGE kończy się błędem i tabela zostaje w poprzedniej wersji.`,
        `<b>Wyjątek: bezwarunkowy DELETE.</b> Dokumentacja Databricks dopuszcza wtedy wiele dopasowań. Usunięcie wiersza daje ten sam wynik bez względu na to, który wiersz źródła je wywołał.`,
        `<b>Dwa wiersze źródła mają ten sam nowy klucz.</b> Żaden nie jest dopasowany, więc <code>WHEN NOT MATCHED</code> wstawi oba. Powstaje duplikat i nie ma błędu. To wniosek z definicji klauzuli (wstawia wiersz dla każdego niedopasowanego wiersza źródła), a nie wynik uruchomienia.`
      ),
      p(`Dlatego paczkę deduplikuje się przed MERGE do jednego wiersza na klucz, na przykład podzapytaniem w <code>USING</code>, które zostawia najnowszy wiersz. Usuwa to oba problemy naraz: błąd i cichy duplikat.`),
      p(`Uwaga na remisy. Gdy dwa wiersze mają ten sam <code>updated_at</code>, samo sortowanie po czasie wybierze jeden z nich przypadkowo i powtórka może wybrać drugi. Dodaj drugą kolumnę sortowania, która rozstrzyga remis zawsze tak samo, na przykład numer sekwencji ze źródła.`),
      h3('Usuwanie tego, czego nie ma w źródle'),
      sql(`WHEN NOT MATCHED BY SOURCE\n  THEN DELETE`, 'Trzecia klauzula'),
      p(`Ta klauzula dotyczy trzeciej grupy, czyli wierszy, które są tylko w celu. W przykładzie skasowałaby wiersze klientów o imionach ${onlyInTarget.join(' i ')}.`),
      warn(
        'Nigdy dla zwykłej paczki zmian',
        `Klauzula usuwa z celu wszystko, czego nie ma w źródle. Paczka z samymi zmianami nie zawiera klientów, którzy się nie zmienili, więc wszyscy zostaliby skasowani.`,
        `Ma sens w dwóch sytuacjach. Pierwsza: źródło jest pełnym, wiarygodnym obrazem danych. Druga: dodatkowy warunek po <code>AND</code> zawęża usuwanie do zakresu, który paczka pokrywa w całości, na przykład do jednego dnia.`
      ),
      h3('Ile kosztuje MERGE'),
      p(`MERGE to join źródła z celem, więc kosztuje jak join. Potem dzieje się to samo co przy UPDATE i DELETE z części ${part('log-transakcyjny')}: Delta znajduje pliki z pasującymi wierszami, zapisuje nowe pliki i dodaje commit z akcjami <code>add</code> i <code>remove</code>.`),
      p(`Stąd koszt, który potrafi zaskoczyć. Przykład: paczka zmienia 500 wierszy, a każdy leży w innym pliku. Bez deletion vectors MERGE przepisze 500 plików w całości, choć w każdym zmienia jeden wiersz. Dlatego dane warto układać po kluczu MERGE, o czym jest część ${part('data-skipping-clustering')}. I dlatego małe, częste zmiany są droższe, niż sugeruje liczba wierszy.`),
      deeper(
        'MERGE: szczegóły zależne od wersji',
        `Klauzula <code>WHEN NOT MATCHED BY SOURCE</code> jest dostępna w Databricks SQL i w nowszych wersjach Databricks Runtime.`,
        `W nowszych wersjach Databricks Runtime wykrywanie wielokrotnych dopasowań bierze pod uwagę także warunki z klauzul <code>WHEN MATCHED</code>, a nie tylko <code>ON</code>. Dokładne numery są w tabeli wersji w części ${part('wybor-platformy')}.`
      )
    ]
  },
  {
    id: 'schemat',
    title: 'Schema enforcement i schema evolution',
    blocks: [
      p(`System źródłowy zaczął wysyłać nową kolumnę <code>channel</code>: z jakiego kanału przyszło zamówienie. Job ładujący nic o tym nie wie. Tabela surowa <code>orders_bronze</code>, do której trafiają paczki, ma ${schema.tableColumns.length} kolumny: ${schema.tableColumns.map(c => `<code>${c}</code>`).join(', ')}. Paczka ma ich pięć.`),
      p(`Możliwe są dwie reakcje i obie bywają słuszne. Tabela może odrzucić paczkę, żeby nikt nie zmienił jej kształtu przez przypadek. Albo może przyjąć nową kolumnę, żeby ładowanie nie stanęło w nocy z powodu drobiazgu.`),
      table(['Paczka', 'Tryb zapisu', 'Wynik', 'Kolumny tabeli po zapisie'], schemaRows, 'Model według dokumentacji Databricks dla INSERT i zapisu z DataFrame.'),
      h3('Domyślnie: tabela pilnuje schematu'),
      p(`Bez dodatkowych ustawień tabela odrzuca zapis, który do niej nie pasuje: każda wstawiana kolumna musi istnieć w tabeli docelowej. Zapis jest odrzucany w całości, nie powstaje commit i tabela się nie zmienia. To <b>schema enforcement</b>.`),
      p(`To jest litera C z ACID w praktyce. Kontrola chroni odbiorców danych przed tym, że tabela po cichu przyjmie coś, czego nikt nie planował.`),
      h3('Na życzenie: zapis może zmienić schemat'),
      p(`Możesz też świadomie pozwolić, żeby zapis zmienił schemat. To <b>schema evolution</b>. Commit zawiera wtedy także zmianę schematu: kolumna <code>channel</code> trafia na koniec tabeli, a starsze wiersze mają w niej NULL. Oszczędza to ręcznego <code>ALTER TABLE</code>.`),
      python(`(batch.write\n  .mode("append")\n  .option("mergeSchema", "true")\n  .saveAsTable("orders_bronze"))`, 'PySpark: dopisanie paczki z ewolucją schematu'),
      list(
        `<code>batch</code> to DataFrame z paczką, która ma pięć kolumn.`,
        `<code>mode("append")</code> dopisuje wiersze do istniejącej tabeli.`,
        `<code>option("mergeSchema", "true")</code> to zgoda na ewolucję: nowe kolumny paczki zostaną dodane do schematu tabeli. Bez tej linii ten sam zapis byłby odrzucony.`
      ),
      p(`Wybór zależy od warstwy. W tabeli surowej zwykle włącza się ewolucję, żeby nowa kolumna w źródle nie zatrzymywała ładowania. W tabelach, na których stoją raporty, zwykle zostaje kontrola.`),
      known(
        'W dbt',
        `Tę samą decyzję podejmujesz w modelu incremental ustawieniem <code>on_schema_change</code>. Wartość <code>fail</code> odpowiada schema enforcement, a <code>append_new_columns</code> odpowiada schema evolution.`,
        `Analogia kończy się na tym, gdzie działa kontrola. W dbt to ustawienie modelu, które dbt sprawdza przy swoim uruchomieniu. W Delta Lake pilnuje tabela, niezależnie od tego, kto i czym do niej pisze. Domyślne zachowania też są inne: w dbt domyślna wartość to <code>ignore</code>.`
      ),
      h3('Czego automatyczna ewolucja nie robi'),
      p(`Automatyczna ewolucja tylko dodaje kolumny. Nie zmieni typu kolumny, nie zmieni jej nazwy i jej nie usunie. Jeśli paczka ma w istniejącej kolumnie inny typ, dane są rzutowane do typu tabeli. Do pozostałych zmian służą osobne funkcje tabeli, zebrane w ramce niżej.`),
      deeper(
        'Zmiana typu, nazwy i usunięcie kolumny',
        `<b>Type widening</b> pozwala poszerzyć typ kolumny, na przykład INT do BIGINT albo FLOAT do DOUBLE, bez przepisywania danych. Włącza się go właściwością tabeli.`,
        `Zmiana nazwy i usunięcie kolumny bez przepisywania danych wymagają funkcji tabeli o nazwie column mapping (mapowanie kolumn).`,
        `Całkowite zastąpienie schematu przy nadpisaniu całej tabeli to opcja <code>overwriteSchema</code>. Automatyczna ewolucja dodaje też nowe pola w kolumnach zagnieżdżonych.`
      ),
      warn(
        'W MERGE reguła jest inna',
        `W MERGE kolumny źródła, których nie ma w celu, są pomijane, a zapis nie jest odrzucany. Błąd dostaniesz dopiero wtedy, gdy wprost przypiszesz wartość do nieistniejącej kolumny. Nowa kolumna ze źródła może więc po cichu nie trafić do tabeli.`
      ),
      deeper(
        'Jak jeszcze włącza się ewolucję',
        `W SQL służą do tego <code>MERGE WITH SCHEMA EVOLUTION</code> oraz <code>INSERT … WITH SCHEMA EVOLUTION</code>. Opcja <code>mergeSchema</code> działa w batchu i w streamingu.`,
        `Ustawienie sesji <code>spark.databricks.delta.schema.autoMerge.enabled</code> nadal działa. Dokumentacja oznacza je jednak jako starsze i nie zaleca go na produkcji, bo włącza ewolucję wszędzie, także tam, gdzie jej nie chciałeś.`,
        `Minimalne wersje Databricks Runtime dla tych poleceń i dla type widening są w tabeli wersji w części ${part('wybor-platformy')}.`
      )
    ]
  }
];
