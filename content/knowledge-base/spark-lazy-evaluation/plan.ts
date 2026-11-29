import * as lesson from '../../spark/lazy-evaluation/lesson';
import { deeper, figure, h3, known, list, p, plan, python, table, warn } from '../blocks';
import type { KbSection } from '../types';
import { ENV, big, keptGroups, lab, neededColumns, part, rowGroups, subs, subsCells, subsColumns, type RowGroup } from './example';

/** Części 4–5: co Spark zyskuje na czekaniu. Plan po optymalizacji, column pruning i predicate pushdown. */

/** Wydruki explain() z lokalnego testu, importowane z lekcji bez zmian. */
const [logical, scan] = lesson.experiments[1].explainers!;
const lines = (codes: { code: string }[]) => codes.map(l => l.code).join('\n');
const readSchema = lesson.tasks.columns.map(c => c[1]);
const sample = subs.slice(0, 5);
const { threshold, otherThresholds, sorted, scattered } = rowGroups;
const skippedMax = sorted.filter(g => g.max <= threshold).map(g => g.max);
/** Grupa jak pudło w archiwum: numer na grzbiecie, zakres kwot i decyzja czytnika. */
const boxes = (groups: RowGroup[]) => groups.map((g, i) => ({ name: `grupa ${i + 1}`, text: `${g.min}–${g.max}: ${g.max > threshold ? 'do rozważenia' : 'pominięta'}` }));
const pd = lab.pushdown;

export const planning: KbSection[] = [
  {
    id: 'plan-po-optymalizacji',
    title: 'Co Spark zyskuje na czekaniu: plan i column pruning',
    blocks: [
      p(`Spark zapisał całą kartkę. Co z nią robi, zanim ruszy? To samo, co zrobiłby rozsądny człowiek: skreśla to, co niepotrzebne, i układa kolejność tak, żeby jak najwcześniej pozbyć się zbędnych danych. Część Sparka, która to robi, nazywa się <b>optymalizatorem</b>.`),
      p(`Efekt jego pracy można obejrzeć, zanim cokolwiek się wykona. Służy do tego metoda <code>explain()</code>.`),
      python(`per_pub.explain(True)`),
      p(`Wydruk jest długi i na pierwszy rzut oka nieprzyjazny, więc pójdziemy przez niego po kawałku. Najpierw zestawienie: co napisałeś, a co Spark zamierza zrobić.`),
      table(
        ['Co jest w kodzie', 'Co jest w planie po optymalizacji'],
        [
          ['<code>read.parquet(path)</code>', '<b>Relation</b>: źródło, cztery kolumny pliku'],
          ['<code>filter(status == "active")</code>', '<b>Filter</b>: Twój warunek i dopisany <code>isnotnull(status)</code>'],
          ['nic', '<b>Project</b>: wybór dwóch kolumn, dopisany przez optymalizator'],
          ['<code>groupBy(...).agg(...)</code>', '<b>Aggregate</b>: grupowanie, liczba wierszy i suma']
        ],
        'Zestawienie kodu z części 1 z wydrukiem planu poniżej.'
      ),
      p(`W planie są dwie rzeczy, których nie napisałeś. Zobaczmy je w prawdziwym wydruku. To plan logiczny po optymalizacji z lokalnego testu (PySpark 4.0.1). Czytaj go od dołu: źródło jest w ostatniej linii, wynik w pierwszej.`),
      plan(lines(logical.lines), logical.title),
      list(
        `<b>Relation</b>, czyli <code>FROM</code>. Źródło: plik Parquet i wszystkie cztery kolumny. Plan logiczny mówi tylko, skąd pochodzą dane. Dopiski <code>#4</code>, <code>#5</code> to wewnętrzne identyfikatory kolumn. Zmieniają się między uruchomieniami i nie niosą znaczenia.`,
        `<b>Filter</b>, czyli <code>WHERE</code>. Twój warunek oraz <code>isnotnull</code>, którego nie pisałeś. NULL nigdy nie jest równy <code>active</code>, więc optymalizator odrzuca takie wiersze od razu.`,
        `<b>Project</b>, czyli <code>SELECT</code>. Tej linii nie ma w kodzie. Po filtrze <code>status</code> nie jest już potrzebny, więc optymalizator sam dopisał wybór dwóch kolumn.`,
        `<b>Aggregate</b>, czyli <code>GROUP BY</code>. Pierwszy nawias to klucze grupowania, drugi to kolumny wyniku. <code>count(1)</code> znaczy to samo co <code>count(*)</code>.`
      ),
      h3('Column pruning: tylko potrzebne kolumny'),
      p(`Najciekawsza jest linia, której nie pisałeś: Project. Optymalizator widzi cały plan, więc wie, których kolumn wynik naprawdę potrzebuje, i resztę wycina. To wycinanie nazywa się <b>column pruning</b>. W dużej tabeli z części ${part('linijka-po-linijce')} to ono sprawia, że czytane są ${big.needed} kolumny z ${big.columns}.`),
      p(`Żeby pruning cokolwiek dał, plik musi pozwalać na czytanie wybranych kolumn. Tu wraca różnica między formatem wierszowym a kolumnowym.`),
      figure(`Ilustracja. Pięć pierwszych wierszy tabeli subs zapisanych wierszami, jak w CSV, i kolumnami, jak w Parquet. Zapytanie potrzebuje trzech kolumn.`, {
        kind: 'cells',
        columns: subsColumns,
        rows: subsCells(sample),
        need: neededColumns,
        panels: [
          { layout: 'row', label: 'Zapis wierszowy (CSV)', note: 'żeby dojść do potrzebnych wartości, trzeba przeczytać całe linie' },
          { layout: 'column', label: 'Zapis kolumnowy (Parquet)', note: 'każda kolumna leży osobno, więc zbędną da się pominąć' }
        ],
        legend: { need: 'potrzebne', read: 'przeczytane niepotrzebnie', skipped: 'pominięte', count: 'przeczytane wartości' }
      }),
      p(`Czy pruning naprawdę dotarł do pliku, pokazuje druga połowa wydruku. Plan logiczny mówi, co policzyć. <b>Plan fizyczny</b> mówi, jakimi operacjami. Jego pierwszy węzeł to odczyt pliku. Te trzy linie czytaj od góry.`),
      plan(lines(scan.lines), scan.title),
      list(
        `<b>FileScan</b> wymienia kolumny, które skan odda dalej. Są trzy, bo <code>status</code> jest jeszcze potrzebny do filtra.`,
        `<b>PushedFilters</b> to warunki przekazane czytnikowi pliku. Co z nich wynika, a co nie, wyjaśnia następna część.`,
        `<b>ReadSchema</b> to kolumny, o które Spark poprosił plik: trzy z czterech. <code>subscription_id</code> nie jest czytany, choć nigdzie nie ma <code>select</code>. To najprostszy sposób, żeby sprawdzić, czy column pruning zadziałał.`
      ),
      p(`Ta sama linia dla trzech zapytań na tym samym pliku:`),
      table(
        ['Zapytanie', 'Kolumny w ReadSchema'],
        [
          ['<code>count()</code> na całym pliku', `${readSchema[0]}: do policzenia wierszy nie trzeba żadnej kolumny`],
          ['filtr po <code>status</code>, potem <code>count()</code>', `${readSchema[1]}: sam <code>status</code>`],
          ['filtr, <code>groupBy</code> i suma <code>price</code>', `${readSchema[2]}: <code>publisher_id</code>, <code>status</code>, <code>price</code>`]
        ],
        'Z prawdziwego explain() w lokalnym teście (PySpark 4.0.1, plik Parquet o czterech kolumnach).'
      ),
      p(`Im mniej kolumn potrzebuje wynik, tym mniej Spark czyta. I nie musisz o tym pamiętać w kodzie: wystarczy, że Spark widzi cały plan.`),
      known(
        'W Snowflake',
        `Query Profile pokazuje po wykonaniu operatory zapytania i liczbę przeskanowanych mikropartycji. <code>df.explain()</code> pokazuje plan jeszcze przed wykonaniem, tak jak <code>EXPLAIN</code>. Po wykonaniu ten sam plan, z liczbami wierszy, jest w zakładce SQL w Spark UI. Na serverless w Databricks Spark UI nie ma, zastępuje go query profile.`,
        `Analogia kończy się na sterowaniu. W Snowflake nie decydujesz o fizycznym wykonaniu. W Sparku część decyzji jest Twoja: liczba partycji, czyli kawałków, na które Spark dzieli dane, sposób łączenia tabel, cache. Dlatego czytanie planu jest tu codzienną umiejętnością.`
      ),
      deeper(
        'Tryby explain() i nazwa optymalizatora',
        `<code>explain()</code> bez argumentów drukuje tylko plan fizyczny. <code>explain(True)</code>, czyli tryb <code>extended</code>, drukuje plany logiczne i fizyczny. Są jeszcze tryby <code>formatted</code> (zarys planu fizycznego i osobno szczegóły węzłów), <code>cost</code> (plan logiczny ze statystykami, jeśli są) i <code>codegen</code>.`,
        `W materiałach o Sparku optymalizator występuje pod nazwą Catalyst. Warto ją rozpoznawać, choć do czytania planu nie jest potrzebna.`,
        `Zakres: wycinanie kolumn przy odczycie działa dla formatów kolumnowych, takich jak Parquet. Dla CSV Spark i tak musi przeczytać całe linie.`
      )
    ]
  },
  {
    id: 'predicate-pushdown',
    title: 'Predicate pushdown: czy trzeba czytać cały plik',
    blocks: [
      p(`Column pruning oszczędza kolumny. Czy da się też nie czytać wierszy, które i tak odpadną na filtrze?`),
      p(`Wyobraź sobie archiwum z fakturami w pudłach. Na grzbiecie każdego pudła ktoś zapisał najmniejszą i największą kwotę faktury w środku. Szukasz faktur powyżej ${threshold} zł. Pudła z napisem „${sorted[0].min}–${sorted[0].max}” nie musisz otwierać: nic w nim nie spełni warunku.`),
      p(`Znasz ten mechanizm ze Snowflake pod nazwą pruning. Usługa pamięta dla każdej mikropartycji zakres wartości kolumn i pomija te, które nie mogą pasować do filtra. Plik Parquet ma coś podobnego w środku: zapisuje wiersze grupami i dla każdej grupy może pamiętać najmniejszą i największą wartość kolumny.`),
      p(`Weźmy filtr <code>amount &gt; ${threshold}</code> i plik z czterema takimi grupami.`),
      figure(`Ilustracja. Cztery grupy wierszy i zakres wartości <code>amount</code> w każdej, w dwóch ułożeniach tych samych danych. Filtr: amount > ${threshold}. Wartości są wymyślone.`, {
        kind: 'stacks',
        columns: [
          { label: `Dane ułożone po amount: do rozważenia ${keptGroups(sorted, threshold)} z ${sorted.length}`, layers: boxes(sorted) },
          { label: `Wartości rozsiane po pliku: do rozważenia ${keptGroups(scattered, threshold)} z ${scattered.length}`, layers: boxes(scattered) }
        ]
      }),
      p(`Takie grupy wierszy, zapisane w pliku jedna za drugą, nazywają się <b>row groups</b>. Jeśli największa wartość w grupie nie przekracza progu, żaden jej wiersz nie spełni warunku. Czytnik może wtedy pominąć całą grupę bez zaglądania do środka.`),
      p(`Jest jeden warunek: czytnik pliku musi znać filtr. A filtr jest w planie Sparka, nie w pliku. Dlatego Spark przekazuje warunek do źródła danych. To przekazanie nazywa się <b>predicate pushdown</b>: predykat, czyli warunek filtra, zostaje zepchnięty w dół, do czytnika.`),
      p(`W pierwszym układzie odpadają dwie grupy, te z maksimum ${skippedMax.join(' i ')}. Przy progu ${otherThresholds.high} do rozważenia zostałaby ${keptGroups(sorted, otherThresholds.high)} grupa, a przy progu ${otherThresholds.low} wszystkie ${keptGroups(sorted, otherThresholds.low)}.`),
      p(`W drugim układzie te same wartości są rozsiane po całym pliku. Warunek został przekazany, ale nie ma czego pominąć: każda grupa może zawierać pasujący wiersz. To tak, jakby na każdym pudle w archiwum było napisane „10–5000”.`),
      p(`Dwa zastrzeżenia. Grupa „do rozważenia” jest czytana w całości i nadal może zawierać wiersze, które warunku nie spełniają. Te wiersze Spark odrzuca potem sam, w kroku Filter swojego planu. A samo przekazanie filtra to jeszcze nie oszczędność: ile grup odpadnie, zależy od statystyk w pliku i od ułożenia danych.`),
      h3('To samo na prawdziwym pliku'),
      p(`Lab <code>labs/lazy_evaluation/pushdown_lab.py</code> sprawdza to na pliku z ${pd.rows} wierszy w ${pd.groups} row groups. Filtr <code>amount &gt; ${pd.threshold}</code> spełnia ${pd.matching} wierszy. W lokalnym teście (${ENV}) skan oddał Sparkowi:`),
      table(['Układ danych', 'Pushdown w konfiguracji', 'Wiersze oddane przez skan'], pd.table, 'Liczba wierszy pochodzi z metryki węzła skanu. Ustawienie: spark.sql.parquet.filterPushdown.'),
      p(`46 138 to dokładnie tyle, ile mają 4 grupy z ${pd.groups}, których maksimum przekracza ${pd.threshold}. W danych nieposortowanych każda grupa miała zakres 0..4999, więc pushdown niczego nie pominął. Wynik zapytania jest w każdym z czterech przypadków ten sam. Różni się tylko ilość pracy.`),
      warn(
        'PushedFilters mówi „przekazano”, nie „zaoszczędzono”',
        `W planie fizycznym przekazany warunek widać w linii <code>PushedFilters</code>. We wszystkich czterech wierszach tabeli była identyczna: <code>[IsNotNull(amount), GreaterThan(amount,${pd.threshold})]</code>. Także po wyłączeniu pushdownu w konfiguracji, kiedy skan oddał wszystkie ${pd.rows} wierszy.`,
        `Ta linia mówi więc, co Spark przekazał źródłu. Ile dzięki temu pominięto, pokazuje dopiero liczba wierszy oddanych przez skan.`
      ),
      h3('Co z tego wynika'),
      p(`Pushdown pomaga wtedy, gdy dane są ułożone po kolumnie, po której filtrujesz. Jeśli tabela zdarzeń jest prawie zawsze filtrowana po dacie, opłaca się zapisywać ją posortowaną po dacie. To decyzja przy zapisie, która procentuje przy każdym odczycie.`),
      known(
        'W Snowflake',
        `To ten sam pomysł co pruning mikropartycji, a lekarstwo też jest to samo: ułożyć dane po kolumnie z filtra. W Snowflake robi się to kluczem klastrowania.`,
        `Analogia kończy się na tym, kto prowadzi metadane. W tabelach standardowych Snowflake robi to usługa, automatycznie. W Parquet statystyki są opcjonalne i siedzą w każdym pliku osobno, więc żeby z nich skorzystać, trzeba najpierw otworzyć opis pliku. A o ułożenie danych w plikach musisz zadbać sam, przy zapisie.`
      ),
      deeper(
        'Założenia ilustracji i zakres',
        `Ilustracja zakłada, że plik ma statystyki min i max dla kolumny <code>amount</code>, a czytnik potrafi porównać z nimi ten filtr. Nie każdy warunek da się przekazać i nie każdy plik ma statystyki.`,
        `Pushdown filtrów do Parquet jest w Apache Spark domyślnie włączony (<code>spark.sql.parquet.filterPushdown</code>). W labie wyłączono go tylko po to, żeby pokazać różnicę.`,
        `W tabelach Delta ten sam pomysł działa poziom wyżej, na całych plikach: nazywa się data skipping i opisuje go rozdział o Databricks i Delta Lake.`
      )
    ]
  }
];
