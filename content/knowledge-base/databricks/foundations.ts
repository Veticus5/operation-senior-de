import { figure, h3, known, p, table, tables } from '../blocks';
import type { KbSection } from '../types';
import { part, recordings } from './example';

/** Część 1: fundamenty i mapa platformy. Czytelnik najpierw widzi całość, potem jej elementy. */
export const foundations: KbSection[] = [
  {
    id: 'platforma',
    title: 'Mapa: z czego składa się lakehouse',
    blocks: [
      p(`W Snowflake piszesz <code>CREATE TABLE</code>, potem <code>INSERT</code>, i tyle. Gdzie fizycznie leżą dane, w jakich plikach, kto pilnuje transakcji i co właściwie liczy zapytanie: to sprawy usługi. Nie widzisz ich i nie musisz.`),
      p(`Na Databricks te same sprawy są rozłożone na osobne elementy i każdy ma własną nazwę: object storage, Parquet, Delta Lake, Spark, Unity Catalog. Na początku to przytłacza. Ta część układa je w jedną mapę. Idziemy od dołu, od miejsca, w którym leżą bajty, i przy każdym elemencie pytamy, czego jeszcze brakuje.`),
      h3('Object storage: tu leżą pliki'),
      p(`Punkt wyjścia dobrze znasz: to S3. Chmurowy magazyn plików nazywa się <b>object storage</b>. W AWS to S3, w Azure ADLS, w Google Cloud GCS. Wkładasz plik pod wybraną nazwą i po tej nazwie go odczytujesz. Jest tanio, miejsca nie zabraknie, a pliki nie giną.`),
      p(`Magazyn nie wie nic o tym, co jest w plikach. Nie zna pojęcia tabeli, kolumny ani transakcji. To szafa na pliki.`),
      h3('Data lake: firma wrzuca tam wszystko'),
      p(`Skoro magazyn jest tani, firmy zaczęły zapisywać w nim wszystkie dane: eksporty z baz, logi aplikacji, pliki JSON z API, zdjęcia, nagrania. Taki zbiór nazywa się <b>data lake</b>. Niczego nie trzeba z góry modelować i nic nie przepada.`),
      p(`Wada wychodzi przy pierwszym raporcie. Jezioro plików to nie hurtownia. Żeby policzyć przychód, ktoś musi wiedzieć, które pliki są aktualne, jaki mają układ i czy wczorajszy zapis w ogóle się skończył.`),
      h3('Parquet: format jednego pliku z danymi'),
      p(`Dane tabelaryczne trzeba w czymś zapisać. CSV jest prosty, ale do analityki słaby: nie ma typów, a żeby zsumować jedną kolumnę, trzeba przeczytać wszystkie. Dlatego w data lake'ach przyjął się <b>Parquet</b>: otwarty format pliku, który trzyma dane kolumnami. Plik zna swój schemat, a w metadanych może trzymać statystyki, na przykład najmniejszą i największą wartość kolumny w każdej grupie wierszy.`),
      known(
        'W Snowflake',
        `Najbliższe, co znasz, to mikropartycja: porcja wierszy zapisana kolumnami, z metadanymi o zakresach wartości. Plik Parquet w tabeli na Databricks gra tę samą rolę.`,
        `Analogia kończy się na dostępie. Mikropartycji nie widzisz i nie dotkniesz. Plik Parquet to zwykły plik w Twoim magazynie: można go wylistować, skopiować, otworzyć innym narzędziem albo skasować. To zaleta (otwarty format) i ryzyko (tabelę da się zepsuć z pominięciem silnika).`
      ),
      h3('Czego brakuje: katalog plików to jeszcze nie tabela'),
      p(`Jedna tabela to zwykle wiele plików Parquet w jednym katalogu. I tu kończą się możliwości samego formatu. Parquet opisuje wnętrze jednego pliku. Nie mówi, które pliki razem tworzą tabelę.`),
      p(`Skutki są poważne. Nie ma transakcji: zapis przerwany w połowie zostawia połowę plików. Nie ma UPDATE ani DELETE na pojedynczym wierszu. Nie ma powrotu do wczorajszego stanu. Część ${part('katalog-plikow')} pokazuje to na przykładzie.`),
      h3('Delta Lake: dziennik, który robi z plików tabelę'),
      p(`<b>Delta Lake</b> dokłada do katalogu z plikami Parquet jedną rzecz: dziennik, w którym jest zapisane, które pliki należą do tabeli i jak ta lista się zmieniała. Z tego jednego dodatku biorą się transakcje, UPDATE, DELETE, MERGE i historia wersji. Jak dokładnie, to temat części ${part('katalog-plikow')}–${part('data-skipping-clustering')}.`),
      p(`Dwa słowa łatwo pomylić. Parquet to <b>format pliku</b>. Delta Lake to <b>format tabeli</b> i protokół, czyli umowa o tym, jak czytać i zapisywać katalog plików razem z dziennikiem, żeby każdy program widział tę samą tabelę.`),
      h3('Lakehouse: nazwa architektury'),
      p(`Gdy pliki w data lake'u dostają gwarancje znane z hurtowni (transakcje, schemat, SQL), powstaje <b>lakehouse</b>. Tak nazywa to dokumentacja Databricks: system, który łączy zalety data lake'ów i hurtowni. To nazwa architektury, a nie produktu: dane leżą jako otwarte pliki w tanim magazynie, a zachowują się jak tabele.`),
      h3('Apache Spark: silnik, który liczy'),
      p(`Pliki same się nie przeczytają. Potrzebny jest silnik, który wykona zapytanie: przeczyta pliki, przefiltruje, złączy i zagreguje wiersze. Tym silnikiem jest <b>Apache Spark</b>, który rozkłada pracę na wiele maszyn. W Snowflake jego rolę gra to, co pracuje w środku virtual warehouse.`),
      p(`Maszyny, na których działa silnik, nazywa się w Databricks <b>compute</b>. Grupa takich maszyn, które pracują razem nad jednym obliczeniem, to <b>klaster</b>. Sam Spark ma w Knowledge Base osobne rozdziały. Tutaj wystarczy wiedzieć, że to on czyta i zapisuje pliki.`),
      h3('Unity Catalog: nazwy i uprawnienia'),
      p(`Zostają dwa pytania: jak znaleźć tabelę i kto może ją czytać. Ścieżka w magazynie, na przykład <code>firma-dane/sales/orders/</code>, to słaba nazwa i jeszcze gorsze miejsce do nadawania uprawnień.`),
      p(`<b>Unity Catalog</b> daje tabelom nazwy w postaci <code>katalog.schemat.tabela</code>, tak jak Snowflake <code>baza.schemat.tabela</code>, i jedno miejsce, w którym nadaje się uprawnienia. Taki nadzór nad danymi (kto ma dostęp, skąd dane pochodzą, kto co zrobił) nazywa się <b>governance</b>.`),
      h3('Databricks: wszystko razem jako usługa'),
      p(`<b>Databricks</b> to platforma, która składa te elementy w jeden produkt. Uruchamia i wyłącza compute ze Sparkiem, zapisuje tabele w formacie Delta i prowadzi Unity Catalog. Dokłada też to, czego potrzeba na produkcji: harmonogram zadań, deklaratywne pipeline'y i sposób wdrażania kodu. Dane leżą przy tym w object storage, w otwartym formacie.`),
      table(
        ['Element', 'Co robi', 'Punkt zaczepienia w Snowflake'],
        [
          ['<b>Object storage</b>', 'Przechowuje pliki', 'Magazyn usługi, którego nie widzisz'],
          ['<b>Parquet</b>', 'Format jednego pliku: dane w kolumnach', 'Mikropartycja'],
          ['<b>Delta Lake</b>', 'Dziennik obok plików: transakcje i wersje', 'Transakcje i Time Travel wbudowane w usługę'],
          ['<b>Apache Spark</b>', 'Silnik, który wykonuje zapytania i joby', 'Silnik w środku virtual warehouse'],
          ['<b>Compute</b>', 'Maszyny, na których działa silnik', 'Virtual warehouse'],
          ['<b>Unity Catalog</b>', 'Nazwy obiektów i uprawnienia', 'Baza, schemat, role i granty'],
          ['<b>Databricks</b>', 'Platforma, która to spina', 'Snowflake jako usługa']
        ],
        'Mapa pojęć. Prawa kolumna to punkt zaczepienia, a nie równoważność. Różnice opisują kolejne części.'
      ),
      p(`Dwa skróty, których warto unikać. „Databricks to hostowany Spark” pomija format tabel, governance i orkiestrację. „Databricks to to samo co Snowflake” pomija to, że pliki są Twoje i otwarte, a compute to nie tylko SQL.`),
      h3('Jeden prosty pipeline'),
      p(`Zobaczmy, jak te elementy pracują razem. Sklep internetowy co noc zapisuje plik z zamówieniami z poprzedniego dnia. Rano na dashboardzie ma być przychód dzienny.`),
      figure(`Ilustracja. Droga zamówienia od pliku do raportu. Nazwy tabel wymyślone.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Od pliku do raportu',
            steps: [
              { name: 'Plik JSON', where: 'eksport ze sklepu w object storage', hot: false },
              { name: 'orders_bronze', where: 'tabela Delta: dane surowe', hot: false },
              { name: 'orders', where: 'tabela Delta: dane sprawdzone', hot: true },
              { name: 'revenue_daily', where: 'tabela Delta: przychód na dzień', hot: false },
              { name: 'SQL warehouse', where: 'compute do zapytań SQL', hot: false },
              { name: 'Dashboard', where: 'wykres przychodu', hot: false }
            ]
          }
        ]
      }),
      table(
        ['Krok', 'Co się dzieje', 'Który element pracuje'],
        [
          ['1', 'Sklep zapisuje plik z zamówieniami', 'Object storage'],
          ['2', 'Job dopisuje zawartość pliku do <code>orders_bronze</code>, bez zmian', 'Spark na compute, tabela w formacie Delta'],
          ['3', 'Job czyści dane i aktualizuje <code>orders</code>: zmienia stare zamówienia i dopisuje nowe', 'Spark liczy, Delta Lake pilnuje, żeby zmiana weszła w całości'],
          ['4', 'Job przelicza <code>revenue_daily</code>', 'Spark i Delta Lake'],
          ['5', 'Analityk otwiera dashboard, zapytanie czyta <code>revenue_daily</code>', 'SQL warehouse liczy, Unity Catalog sprawdza uprawnienia'],
          ['6', 'O 2:00 coś musiało to wszystko uruchomić i ponowić po błędzie', 'Harmonogram zadań Databricks (Lakeflow Jobs)']
        ],
        'Ten sam pipeline krok po kroku. Wyróżniona na ilustracji tabela orders jest bohaterem następnych części.'
      ),
      p(`Trzy tabele po kolei, od surowej do gotowej dla raportu, to częsty układ. Wrócimy do niego w części ${part('lakeflow')}, a cały pipeline, już ze wszystkimi mechanizmami, zamyka część ${part('bundles-cicd')}.`),
      h3('Nie każdy plik musi stać się tabelą'),
      p(`Częste nieporozumienie: lakehouse rzekomo zamienia każdy plik w tabelę. Nie zamienia. Ten sam sklep nagrywa rozmowy z infolinii (MP3) i przechowuje faktury (PDF). Te pliki zostają plikami.`),
      p(`Na Databricks trzyma się je w <b>wolumenie</b> Unity Catalog. To katalog plików w object storage, który ma nazwę i uprawnienia tak samo jak tabela. Tabelą staje się tylko to, co ma wiersze i kolumny. Na przykład lista nagrań: który plik, ile sekund trwa, z którego dnia pochodzi.`),
      tables(`Tabela Delta z metadanymi nagrań. Same nagrania są plikami w wolumenie. Dane wymyślone.`, {
        name: 'call_recordings',
        key: ['id'],
        columns: ['id', 'file', 'duration_s', 'call_date'],
        rows: recordings.rows
      }),
      p(`Nagranie leży w wolumenie pod ścieżką <code>${recordings.volumePath}/${recordings.rows[0][1]}</code>. Tabela mówi, gdzie go szukać i co o nim wiadomo. Zapytanie SQL filtruje metadane („rozmowy dłuższe niż 5 minut”), a program, który potrzebuje dźwięku, otwiera plik. Z fakturami jest tak samo: PDF zostaje w wolumenie, a tabelą może być tekst i kwoty z niego wyciągnięte.`),
      h3('Jak czytać dalej'),
      p(`Masz już mapę. Kolejne części idą przez nią po kolei. Najpierw jedna tabela Delta od środka (części ${part('katalog-plikow')}–${part('checkpoint-deletion-vectors')}). Potem poprawność zapisów (${part('rownolegle-zapisy')}–${part('schemat')}), historia danych (${part('time-travel-vacuum')}) i wydajność (${part('male-pliki-optimize')}–${part('data-skipping-clustering')}). Druga połowa to platforma (${part('control-compute-storage')}–${part('unity-catalog')}), budowanie pipeline'ów (${part('change-data-feed')}–${part('bundles-cicd')}) i porównanie platform (${part('microsoft')}–${part('wybor-platformy')}).`)
    ]
  }
];
