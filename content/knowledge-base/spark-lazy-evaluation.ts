import * as lesson from '../spark/lazy-evaluation/lesson';
import { figure, h3, known, list, p, plan, python, table, warn } from './blocks';
import type { KbChapter } from './types';

/**
 * Knowledge Base, rozdział: Transformations, Actions & Lazy Evaluation.
 *
 * Zakres jest ten sam co w lekcji o lazy evaluation, ale to osobny tekst: podręcznik do czytania i powtórek,
 * bez symulatora i quizów. Z lekcji są importowane: wydruki labu, linie planów z explain(), cztery row groups
 * z ilustracji pushdownu, lista operacji i liczby kolumn w ReadSchema. Proza jest napisana od nowa.
 *
 * Skąd są fakty: docs/verified-facts.md, sekcje „Pomiary lokalne" (trzy laby z labs/lazy_evaluation) i
 * „Dokumentacja". Rozdział nie wprowadza nowych faktów ani wyników. Każdy wynik labu jest podany jako
 * lokalny test z zakresem: PySpark 4.0.1 i 4.3.0, local[3], ustawienia domyślne, klasyczny PySpark.
 * Dwie ilustracje (dwa sposoby wykonania, cztery row groups) mają wartości dobrane do przykładu.
 *
 * Kod ma linie do 44 znaków. Wydruki labu i plany są wklejone bez skracania (pilnuje tego test).
 */

const { pushdown, tasks } = lesson;
const [, planExperiment, recount, errors, jobs] = lesson.experiments;
const [logical, scan] = planExperiment.explainers!;
/** Wydruk labu bez znaczników, którymi lekcja wyróżnia liczby. */
const printed = (output: string) => output.replace(/<[^>]+>/g, '');
const lines = (codes: { code: string }[]) => codes.map(l => l.code).join('\n');

/** Zakres testów, powtarzany przy wynikach. */
const ENV = 'PySpark 4.0.1 i 4.3.0, <code>local[3]</code>, ustawienia domyślne';

/** Operacje z zadania „które z nich są akcjami": [nazwa, czy akcja]. `cache` nie jest żadną z dwóch grup. */
const ops = (action: number) => tasks.pickActions.filter(([name, isAction]) => isAction === action && name !== 'cache').map(([name]) => `<code>${name}</code>`).join(', ');

/**
 * Ilustracja row groups używa wariantu `partitions`, który porównuje zakresy na osi kolejnych jednostek.
 * Osią są tu wszystkie minima i maksima grup, posortowane. Filtr „amount > próg" to zakres od pierwszej
 * wartości większej od progu do końca osi, więc grupa jest „do rozważenia" dokładnie wtedy, gdy jej max > próg.
 */
const axis = [...new Set([...pushdown.sorted, ...pushdown.scattered].flatMap(g => [g.min, g.max]))].sort((a, b) => a - b);
const onAxis = (groups: lesson.RowGroup[]) => groups.map(g => [axis.indexOf(g.min) + 1, axis.indexOf(g.max) + 1] as [number, number]);
const threshold = pushdown.defaultFilter;
const kept = (groups: lesson.RowGroup[], limit: number) => groups.filter(g => g.max > limit).length;
const skippedMax = pushdown.sorted.filter(g => g.max <= threshold).map(g => g.max);

export const sparkLazyEvaluation: KbChapter = {
  id: 'spark-lazy-evaluation',
  area: 'spark',
  title: lesson.meta.title,
  subtitle: 'Dlaczego Spark odkłada pracę, dopóki nie poprosisz o wynik, i co z tego wynika: plan, ponowne liczenie, cache i błędy daleko od winnej linijki.',
  lessonId: lesson.meta.id,
  checked: '2026-11-26',
  lead: [
    `Ten rozdział tłumaczy, dlaczego Spark odkłada pracę, dopóki nie poprosisz o wynik, i co z tego wynika na co dzień: jak czytać plan, kiedy praca się powtarza, czym jest cache i gdzie pojawiają się błędy.`,
    `Liczby pochodzą z lokalnych testów (<code>labs/lazy_evaluation</code>): PySpark 4.0.1 i 4.3.0, klasyczny PySpark w trybie <code>local[3]</code>, czyli jeden proces z trzema wątkami, ustawienia domyślne. To obserwacje, a nie gwarancje Sparka. O Spark Connect, Databricks i serverless tekst mówi tylko to, co podaje dokumentacja. Dwie ilustracje mają wartości dobrane do przykładu.`
  ],
  sections: [
    {
      id: 'linijka-po-linijce',
      title: 'Cztery linijki i dwa miliardy wierszy',
      blocks: [
        p(`W object storage leży tabela zdarzeń w plikach Parquet: 2 mld wierszy, 80 kolumn. Chcesz policzyć przychód z aktywnych subskrypcji dla każdego wydawcy. W PySparku piszesz to tak:`),
        python(`events = spark.read.parquet(path)\nactive = events.filter(\n    col("status") == "active"\n)\nslim = active.select(\n    "publisher_id", "price"\n)\nrevenue = (\n    slim.groupBy("publisher_id")\n    .sum("price")\n)`),
        p(`Pytanie, od którego zależy wszystko dalej: <b>co ma się stać po każdej z tych linijek?</b>`),
        h3('Gdyby każda linijka wykonywała się od razu'),
        p(`Tak działa pandas i tak działa zwykły Python. <code>filter</code> przemieliłby 2 mld wierszy i wszystkie 80 kolumn, a wynik zostałby w pamięci. Dopiero potem <code>select</code> wyrzuciłby 78 kolumn, które przed chwilą zostały niepotrzebnie przeczytane.`),
        p(`W SQL nikt by tak tego nie policzył. Kiedy wysyłasz zapytanie do Snowflake, optymalizator widzi je w całości: wie, że potrzebujesz 3 kolumn z 80 i tylko aktywnych wierszy. Czyta więc tyle, ile musi. Ty mówisz, <b>co</b> chcesz dostać, a silnik decyduje, <b>jak</b> to policzyć. Taki język nazywa się deklaratywnym.`),
        p(`Spark chce dać to samo w Pythonie. Kłopot w tym, że Python podaje mu zapytanie po kawałku i Spark nigdy nie wie, czy to już koniec.`),
        h3('Rozwiązanie: zapisać plan i poczekać'),
        p(`Każda z czterech linijek tylko dopisuje krok do planu. Żaden wiersz nie jest przetwarzany. Dopiero gdy poprosisz o wynik, na przykład przez <code>revenue.show()</code>, Spark ma w ręku całe zapytanie. Upraszcza je, tak jak zrobiłby to silnik SQL, i wykonuje.`),
        figure(`Ilustracja. To samo zapytanie wykonane na dwa sposoby. Wyróżnione kroki czytają albo niosą wszystkie 80 kolumn. To schemat proporcji, nie pomiar.`, {
          kind: 'lanes',
          lanes: [
            {
              label: 'Linijka po linijce',
              steps: [
                { name: 'filter', where: 'wszystkie wiersze, 80 kolumn', hot: true },
                { name: 'select', where: 'wynik pośredni, 80 kolumn', hot: true },
                { name: 'groupBy', where: '2 kolumny', hot: false }
              ]
            },
            {
              label: 'Najpierw cały plan',
              steps: [
                { name: 'Zapis planu', where: 'cztery linijki, zero wierszy', hot: false },
                { name: 'Uproszczenie', where: 'gdy poprosisz o wynik', hot: false },
                { name: 'Jedno przejście', where: '3 kolumny z 80', hot: false }
              ]
            }
          ]
        }),
        p(`Trzy kolumny z 80 da się przeczytać dlatego, że Parquet jest formatem kolumnowym: wartości każdej kolumny są zapisane osobno, więc pozostałych 77 nie trzeba ruszać.`)
      ]
    },
    {
      id: 'transformacje-akcje',
      title: 'Transformacje, akcje i lazy evaluation',
      blocks: [
        p(`Z tego pomysłu biorą się trzy pojęcia. Operacja, która tylko dopisuje krok do planu i zwraca nowy DataFrame, to <b>transformacja</b>. Operacja, która żąda wyniku, to <b>akcja</b>. Sama strategia odkładania pracy do akcji nazywa się <b>lazy evaluation</b>.`),
        p(`DataFrame nie jest więc pojemnikiem z danymi. To plan: opis tego, skąd wziąć dane i co z nimi zrobić.`),
        list(`<b>Transformacje:</b> ${ops(0)}, a także <code>select</code>.`, `<b>Akcje:</b> ${ops(1)}.`),
        p(`Dwie operacje łatwo źle zaklasyfikować. <code>orderBy</code> jest transformacją, choć jej wykonanie jest kosztowne: koszt pojawi się dopiero przy akcji. <code>cache()</code> nie jest akcją. To leniwy znacznik, o którym jest osobna część.`),
        p(`Dopiszmy do przykładu dwie linijki i przejdźmy całość.`),
        python(`revenue.cache()\nrevenue.show()`),
        list(
          `<code>read.parquet</code> nie przetwarza wierszy, ale nie jest całkiem bezczynne. Wyjaśnia to następna część.`,
          `<code>filter</code>, <code>select</code> i <code>groupBy</code> z <code>sum</code> to transformacje. Ostatnia brzmi jak liczenie, ale nadal tylko dopisuje krok.`,
          `<code>cache()</code> zaznacza, co zapamiętać. Niczego nie uruchamia.`,
          `<code>show()</code> to akcja. Dopiero tu Spark optymalizuje cały plan i czyta wiersze. Przy okazji wypełnia cache.`
        ),
        p(`Różnicę widać nawet na zegarku. W lokalnym teście na pliku z 9 wierszami (${ENV}) zdefiniowanie <code>filter</code> i <code>groupBy</code> trwało 0,24 s, a jedno <code>show()</code> 1,32 s. Czasy zależą od maszyny. Ważny jest kierunek: definicja to tylko zbudowanie i sprawdzenie planu, więc jej czas nie zależy od liczby wierszy.`),
        known(
          'W dbt',
          `Model dbt to SELECT, który sam niczego nie liczy. Pracę uruchamia dopiero <code>dbt run</code> albo zapytanie do widoku. Model zmaterializowany jako <code>view</code> to definicja wykonywana przy zapytaniu i DataFrame zachowuje się podobnie. To łańcuch CTE, tylko budowany w Pythonie.`,
          `Analogia kończy się w dwóch miejscach. Widok żyje w bazie i każdy może go odpytać, a DataFrame istnieje tylko w Twojej sesji. I <code>cache()</code> nie jest odpowiednikiem <code>materialized='table'</code>. Trwały odpowiednik tabeli to zapis, na przykład <code>saveAsTable</code>.`
        )
      ]
    },
    {
      id: 'przed-akcja',
      title: 'Czego Spark nie odkłada: schemat',
      blocks: [
        p(`„Spark nic nie czyta przed akcją” to mit. Żeby przyjąć linijkę z <code>filter</code>, Spark musi wiedzieć, czy kolumna <code>status</code> w ogóle istnieje. Potrzebuje <b>schematu</b>, czyli listy kolumn i ich typów.`),
        p(`Skąd go bierze, zależy od źródła. Plik Parquet ma na końcu opis swojej zawartości, więc przy odczycie ze ścieżki Spark zagląda do niego od razu. To odczyt opisu danych, a nie wierszy.`),
        p(`Da się to policzyć. Porcja pracy, którą Spark faktycznie wysyła do wykonania, nazywa się <b>job</b>. Każdy job widać potem w Spark UI, czyli na stronie diagnostycznej aplikacji. Licząc joby, liczymy więc momenty, w których Spark naprawdę coś robił. W lokalnym teście (${ENV}) wyszło tak:`),
        table(
          ['Co definiujesz', 'Joby już przy definicji'],
          [
            ['<code>read.parquet(ścieżka)</code>', '1'],
            ['<code>read.schema(...).parquet(ścieżka)</code>', '0'],
            ['<code>spark.table(...)</code> i <code>filter</code>', '0'],
            ['<code>read.csv</code> z nagłówkiem', '1'],
            ['<code>read.csv</code> z nagłówkiem i <code>inferSchema</code>', '2'],
            ['<code>groupBy(...).pivot("status")</code>', '4'],
            ['<code>groupBy(...).pivot("status", [wartości])</code>', '0']
          ],
          'Lokalny test: jeden mały plik, jedna maszyna. Liczby pokazują mechanizm i nie są regułą.'
        ),
        list(
          `<b>Parquet.</b> Job pojawia się tylko wtedy, gdy Spark musi sam zajrzeć do pliku po schemat. Gdy podasz schemat albo czytasz tabelę, której schemat jest zapisany w katalogu, jobów jest zero.`,
          `<b>CSV.</b> Z <code>inferSchema</code> dochodzi drugi job, bo żeby zgadnąć typy, Spark musi przeczytać dane. Tutaj przed akcją czytane są już wiersze.`,
          `<b>pivot.</b> To transformacja, która liczy od razu. Bez listy wartości Spark musi najpierw sprawdzić, jakie wartości są w danych, bo od nich zależy, jakie kolumny powstaną.`
        ),
        p(`Wniosek praktyczny: w potokach produkcyjnych podawaj schemat jawnie albo czytaj tabelę z katalogu. Zdanie, które się broni, brzmi: zwykłe transformacje nie przetwarzają wierszy przed akcją, ale schemat Spark potrafi ustalić wcześniej.`)
      ]
    },
    {
      id: 'plan-po-optymalizacji',
      title: 'Plan po optymalizacji i column pruning',
      blocks: [
        p(`Co Spark zyskuje na czekaniu, widać w planie. Weźmy mały plik Parquet z czterema kolumnami: <code>subscription_id</code>, <code>publisher_id</code>, <code>status</code> i <code>price</code>. Zapytanie filtruje po <code>status</code>, grupuje po <code>publisher_id</code>, liczy wiersze i sumuje <code>price</code>. W kodzie nie ma żadnego <code>select</code>.`),
        p(`Plan pokazuje metoda <code>explain()</code>, jeszcze przed wykonaniem. Oto plan logiczny po optymalizacji z lokalnego testu (PySpark 4.0.1). Czytaj go od dołu: źródło jest w ostatniej linii, wynik w pierwszej.`),
        plan(lines(logical.lines), logical.title),
        list(
          `<b>Relation</b>, czyli <code>FROM</code>. Źródło: plik Parquet i wszystkie cztery kolumny. Plan logiczny mówi tylko, skąd pochodzą dane. Dopiski <code>#4</code>, <code>#5</code> to wewnętrzne identyfikatory kolumn. Zmieniają się między uruchomieniami i nie niosą znaczenia.`,
          `<b>Filter</b>, czyli <code>WHERE</code>. Twój warunek oraz <code>isnotnull</code>, którego nie pisałeś. NULL nigdy nie jest równy <code>active</code>, więc optymalizator odrzuca takie wiersze od razu.`,
          `<b>Project</b>, czyli <code>SELECT</code>. Tej linii nie ma w kodzie. Po filtrze <code>status</code> nie jest już potrzebny, więc optymalizator sam dopisał wybór dwóch kolumn. Wycinanie niepotrzebnych kolumn nazywa się <b>column pruning</b>.`,
          `<b>Aggregate</b>, czyli <code>GROUP BY</code>. Pierwszy nawias to klucze grupowania, drugi to kolumny wyniku. <code>count(1)</code> znaczy to samo co <code>count(*)</code>.`
        ),
        p(`Plan logiczny mówi, co policzyć. Plan fizyczny mówi, jakimi operacjami. Jego pierwszy węzeł to odczyt pliku. Te trzy linie czytaj od góry.`),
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
            ['<code>count()</code> na całym pliku', `${tasks.columns[0][1]}: do policzenia wierszy nie trzeba żadnej kolumny`],
            ['filtr po <code>status</code>, potem <code>count()</code>', `${tasks.columns[1][1]}: sam <code>status</code>`],
            ['filtr, <code>groupBy</code> i suma <code>price</code>', `${tasks.columns[2][1]}: <code>publisher_id</code>, <code>status</code>, <code>price</code>`]
          ],
          'Z prawdziwego explain() w lokalnym teście (PySpark 4.0.1, plik Parquet o czterech kolumnach).'
        ),
        p(`Zakres: wycinanie kolumn działa tu dlatego, że Parquet jest formatem kolumnowym. Dla CSV Spark i tak musi przeczytać całe linie.`),
        known(
          'W Snowflake',
          `Query Profile pokazuje po wykonaniu operatory zapytania i liczbę przeskanowanych mikropartycji. <code>df.explain()</code> pokazuje plan jeszcze przed wykonaniem. Po wykonaniu ten sam plan, z liczbami wierszy, jest w zakładce SQL w Spark UI. Na serverless w Databricks Spark UI nie ma, zastępuje go query profile.`,
          `Analogia kończy się na sterowaniu. W Snowflake nie decydujesz o fizycznym wykonaniu. W Sparku część decyzji jest Twoja: liczba partycji, sposób łączenia tabel, cache. Dlatego czytanie planu jest tu codzienną umiejętnością.`
        )
      ]
    },
    {
      id: 'predicate-pushdown',
      title: 'Predicate pushdown: czy trzeba czytać cały plik',
      blocks: [
        p(`Column pruning oszczędza kolumny. Czy da się też nie czytać wierszy? Weźmy filtr <code>amount &gt; ${threshold}</code>. Plik Parquet zapisuje wiersze grupami i dla każdej grupy może pamiętać najmniejszą i największą wartość kolumny.`),
        figure(`Ilustracja. Cztery grupy wierszy i zakres wartości <code>amount</code> w każdej, w dwóch ułożeniach tych samych danych. Wartości są wymyślone.`, {
          kind: 'partitions',
          units: axis.map(String),
          filter: { label: `Filtr: amount > ${threshold}`, range: [axis.findIndex(v => v > threshold) + 1, axis.length] },
          layouts: [
            { label: 'Dane ułożone po amount', note: 'zakresy grup się nie nakładają', parts: onAxis(pushdown.sorted) },
            { label: 'Wartości rozsiane po pliku', note: 'każda grupa ma prawie pełny zakres', parts: onAxis(pushdown.scattered) }
          ],
          legend: { read: 'do rozważenia', skipped: 'pominięta', count: 'grupy do rozważenia' }
        }),
        p(`Takie grupy wierszy, zapisane w pliku jedna za drugą, nazywają się <b>row groups</b>. Jeśli największa wartość w grupie nie przekracza progu, żaden jej wiersz nie spełni warunku. Czytnik może wtedy pominąć całą grupę bez zaglądania do środka.`),
        p(`Żeby to zrobić, czytnik musi znać warunek. Dlatego Spark przekazuje go do źródła. To przekazanie nazywa się <b>predicate pushdown</b>.`),
        p(`W pierwszym układzie odpadają dwie grupy, te z maksimum ${skippedMax.join(' i ')}. Przy progu ${pushdown.filters[2]} do rozważenia zostałaby ${kept(pushdown.sorted, pushdown.filters[2])} grupa, a przy progu ${pushdown.filters[0]} wszystkie ${kept(pushdown.sorted, pushdown.filters[0])}. W drugim układzie te same wartości są rozsiane po całym pliku. Warunek został przekazany, ale nie ma czego pominąć: każda grupa może zawierać pasujący wiersz.`),
        p(`Dwa zastrzeżenia. Grupa „do rozważenia” jest czytana w całości i nadal może zawierać wiersze, które warunku nie spełniają. Te wiersze Spark odrzuca potem sam, w kroku Filter swojego planu. A samo przekazanie filtra to jeszcze nie oszczędność: ile grup odpadnie, zależy od statystyk w pliku i od ułożenia danych. Ilustracja zakłada, że plik ma statystyki min i max, a czytnik potrafi porównać z nimi ten filtr.`),
        h3('To samo na prawdziwym pliku'),
        p(`Lab <code>labs/lazy_evaluation/pushdown_lab.py</code> sprawdza to na pliku z 400 000 wierszy w 31 row groups. Filtr <code>amount &gt; 4500</code> spełnia 39 920 wierszy. W lokalnym teście (${ENV}) skan oddał Sparkowi:`),
        table(
          ['Układ danych', 'Pushdown w konfiguracji', 'Wiersze oddane przez skan'],
          [
            ['posortowane po <code>amount</code>', 'włączony', '46 138'],
            ['posortowane po <code>amount</code>', 'wyłączony', '400 000'],
            ['nieposortowane', 'włączony', '400 000'],
            ['nieposortowane', 'wyłączony', '400 000']
          ],
          'Liczba wierszy pochodzi z metryki węzła skanu. Ustawienie: spark.sql.parquet.filterPushdown.'
        ),
        p(`46 138 to dokładnie tyle, ile mają 4 grupy z 31, których maksimum przekracza 4500. W danych nieposortowanych każda grupa miała zakres 0..4999, więc pushdown niczego nie pominął.`),
        warn(
          'PushedFilters mówi „przekazano”, nie „zaoszczędzono”',
          `W planie fizycznym przekazany warunek widać w linii <code>PushedFilters</code>. We wszystkich czterech wierszach tabeli była identyczna: <code>[IsNotNull(amount), GreaterThan(amount,4500)]</code>. Także po wyłączeniu pushdownu w konfiguracji, kiedy skan oddał wszystkie 400 000 wierszy.`,
          `Ta linia mówi więc, co Spark przekazał źródłu. Ile dzięki temu pominięto, pokazuje dopiero liczba wierszy oddanych przez skan.`
        ),
        known(
          'W Snowflake',
          `To ten sam pomysł co pruning mikropartycji: Snowflake trzyma dla każdej mikropartycji zakres wartości kolumn i pomija te, które nie mogą pasować do filtra.`,
          `Analogia kończy się na tym, kto prowadzi metadane. W tabelach standardowych Snowflake robi to usługa, automatycznie. W Parquet statystyki są opcjonalne i siedzą w każdym pliku osobno, więc żeby z nich skorzystać, trzeba najpierw otworzyć opis pliku. W obu systemach skuteczność zależy od ułożenia danych.`
        )
      ]
    },
    {
      id: 'druga-akcja',
      title: 'Druga akcja: co Spark liczy od nowa',
      blocks: [
        p(`Plan jest wykonywany przy akcji. Co się stanie, gdy na tym samym DataFrame wywołasz drugą akcję? Spark domyślnie nie przechowuje wyniku pierwszej.`),
        p(`Żeby to zobaczyć, w labie filtr przechodzi przez UDF, czyli własną funkcję Pythona wywoływaną dla każdego wiersza. Funkcja <code>seen()</code> nie robi nic poza zwiększaniem licznika. Plik ma 9 wierszy w jednej partycji, czyli w jednym kawałku danych liczonym osobno.`),
        python(`df = (\n    subs.filter(\n        seen(col("status")) == "active"\n    )\n    .groupBy("publisher_id")\n    .count()\n)\ndf.show()\ndf.count()\ndf.show()\nprint(counter.value)`),
        p(`W lokalnym teście (${ENV}, bez cache) licznik pokazał kolejno 9, 18 i 27. Każda z trzech akcji zbudowała własne zapytanie i wykonała plan od źródła. Wydruk labu dla dwóch akcji i dla wariantów opisanych niżej:`),
        plan(printed(recount.output!), 'Wydruk labu lazy_lab.py'),
        h3(`Wyjątek: ponowne użycie wyników shuffle'u`),
        p(`Ostatnia linia wydruku łamie regułę. <code>groupBy</code> wymaga <b>shuffle'u</b>, czyli przetasowania wierszy tak, żeby te same klucze spotkały się w jednym miejscu. Wynik shuffle'u ląduje w plikach na dysku. Przy drugim <code>collect()</code> Spark użył tych plików ponownie i pominął etap (stage), który je wytworzył. W Spark UI było widać jeden etap wykonany i jeden pominięty.`),
        p(`Osobny lab warunków, <code>lazy_conditions_lab.py</code>, pokazał, jak wąski jest ten wyjątek. Ponowne użycie zadziałało tylko w jednym przypadku: powtórzone <code>collect()</code> na tym samym obiekcie DataFrame, w planie z shuffle'em. Od nowa liczyły (9, potem 18):`),
        list(
          `<code>show()</code> dwa razy, <code>count()</code> dwa razy oraz <code>show()</code> i <code>count()</code>. Te akcje budują pod spodem nowe zapytanie, więc nie mają czego użyć ponownie.`,
          `<code>collect()</code> na DataFrame pochodnym, zbudowanym na tym samym planie.`,
          `Każdy plan bez shuffle'u, także z powtórzonym <code>collect()</code>.`
        ),
        p(`Dlatego dokumentacja mówi ostrożnie, że wynik „may be recomputed” przy każdej akcji. Zdanie, które się broni: bez cache kolejna akcja może policzyć część albo całość planu od nowa.`),
        warn(
          'Licznik w UDF to narzędzie do nauki',
          `Na klastrze ponowione zadania mogą taki licznik zawyżyć. Liczba wywołań UDF nie jest też przez Sparka gwarantowana: optymalizator może wywołania wyeliminować albo powtórzyć. W potoku produkcyjnym nie opieraj na nim logiki.`
        )
      ]
    },
    {
      id: 'cache',
      title: 'cache(): tymczasowa kopia, nie tabela',
      blocks: [
        p(`Jeśli jeden wynik zasila kilka akcji, możesz poprosić Sparka, żeby go zapamiętał: <code>df.cache()</code>. W teście z licznikiem po samym <code>cache()</code> było 0, a po kolejnych trzech akcjach 9, 9 i 9. Pierwsza akcja policzyła dane i wypełniła cache, następne czytały już z niego.`),
        p(`Cztery własności, które odróżniają cache od tabeli. Liczby pochodzą z lokalnego testu <code>lazy_conditions_lab.py</code> (${ENV}).`),
        list(
          `<b>Jest leniwy.</b> Samo wywołanie niczego nie liczy. Zaznacza, co zapamiętać, a dane trafiają do cache dopiero przy akcji.`,
          `<b>Wypełnia się kawałkami.</b> Na pliku w 3 partycjach <code>take(1)</code> policzyło i zapamiętało 1 partycję z 3 (licznik 3). Dopiero <code>count()</code> dopełniło resztę (licznik 9, 3 z 3). W cache trafia to, co akcja faktycznie policzyła. W teście z jedną partycją wszystko poszło gładko tylko dlatego, że pierwsze <code>show()</code> policzyło ją w całości.`,
          `<b>Nie jest trwały.</b> Domyślnie DataFrame trafia do pamięci, a to, co się nie mieści, na dysk (poziom <code>MEMORY_AND_DISK_DESER</code>). Według dokumentacji Spark sam usuwa najdawniej używane partycje, gdy brakuje miejsca, a utraconą partycję liczy od nowa z planu. Po <code>unpersist()</code> licznik w labie znów urósł o 9.`,
          `<b>Spark rozpoznaje go po planie, a nie po nazwie zmiennej.</b> DataFrame pochodny czytał z cache. Identyczny plan zbudowany od zera w innej zmiennej też w niego trafił.`
        ),
        table(
          ['', 'cache() i persist()', 'Zapis do tabeli'],
          [
            ['Jak długo żyje', 'do końca sesji albo do usunięcia z pamięci', 'trwale'],
            ['Kto może czytać', 'ta sama sesja Sparka', 'także inne joby'],
            ['Gdy dane znikną', 'Spark liczy je od nowa z planu', 'wynik nie zależy już od planu']
          ],
          'cache() to persist() z domyślnym poziomem przechowywania.'
        ),
        p(`Reguła: cache dla wyniku, którego używa kilka akcji w jednym jobie. Zapis do tabeli dla wszystkiego, co ma przetrwać.`),
        known(
          'W Snowflake',
          `Snowflake ma result cache: potrafi oddać wynik identycznego zapytania bez liczenia, sam z siebie. <code>cache()</code> w Sparku to coś innego. Włączasz go ręcznie, dla wskazanego DataFrame i tylko na czas sesji.`,
          `W samym Apache Spark odpowiednika result cache nie ma. To wniosek z dokumentacji, która mówi, że wynik może być liczony od nowa przy każdej akcji, a nie cytat z niej.`
        )
      ]
    },
    {
      id: 'bledy',
      title: 'Kiedy zobaczysz błąd',
      blocks: [
        p(`Odkładanie pracy przesuwa też błędy. Poniżej trzy wiersze danych, a w jednym z nich wartość <code>"abc"</code>, którą kod próbuje zamienić na liczbę.`),
        python(`rows = [\n    ("1", "10"), ("2", "abc"), ("3", "30")\n]\nraw = spark.createDataFrame(\n    rows, "id string, amount_str string"\n)\ntyped = raw.withColumn(\n    "amount",\n    col("amount_str").cast("int"),\n)\nbig = typed.filter(col("amount") > 5)\nprint("zdefiniowane")\nbig.show()`),
        p(`Błędny rzut jest w linijce z <code>cast</code>. Mimo to program wypisze „zdefiniowane” i zatrzyma się dopiero na <code>show()</code>. Wydruk labu dla tego przypadku i dla literówki w nazwie kolumny (${ENV}):`),
        plan(printed(errors.output!), 'Wydruk labu lazy_lab.py'),
        p(`To dwa różne rodzaje błędów.`),
        list(
          `<b>Błąd w planie.</b> Literówkę w nazwie kolumny Spark złapał od razu, bo już przy definicji sprawdza, czy plan zgadza się ze schematem.`,
          `<b>Błąd w danych.</b> Linijka z <code>cast</code> przeszła, bo tylko dopisała krok do planu. Wartość <code>"abc"</code> została dotknięta dopiero wtedy, gdy dane popłynęły, czyli przy akcji.`
        ),
        p(`Skutek praktyczny: komunikat pojawia się daleko od linijki, która zawiniła. Szukając przyczyny, patrz na miejsce, w którym wyrażenie powstało, a nie na akcję, która je uruchomiła.`),
        h3('Trzy warunki tego wyniku'),
        list(
          `<b>Tryb ANSI.</b> To ustawienie, przy którym Spark trzyma się ścisłych reguł SQL: nieudany rzut kończy się błędem. W Sparku 4 jest domyślnie włączone, tak też było w labie. Z wyłączonym ANSI ten sam kod nie zgłosił błędu i zwrócił <code>NULL</code>. To samo daje <code>try_cast</code>.`,
          `<b>Wyrażenie musi zostać wyliczone.</b> <code>select("id").collect()</code> i <code>count()</code> na tym samym DataFrame przeszły bez błędu. Akcja nie potrzebowała kolumny z rzutem, więc optymalizator ją wyciął i wartość <code>"abc"</code> nigdy nie została dotknięta. Błąd w danych może siedzieć w planie niezauważony.`,
          `<b>Spark Classic, nie Spark Connect.</b> W Spark Connect Twój program jest klientem i wysyła plan do serwera. Według dokumentacji sprawdzenie planu jest tam odłożone: zła nazwa kolumny wychodzi dopiero przy akcji albo przy pytaniu o schemat. Serverless w Databricks udostępnia tylko API Spark Connect. Tego wariantu lab nie uruchamia.`
        )
      ]
    },
    {
      id: 'joby',
      title: 'Jedna akcja to nie zawsze jeden job',
      blocks: [
        p(`Ile jobów uruchamia jedno <code>show()</code>? Odruchowa odpowiedź to jeden. W lokalnym teście (${ENV}) ten sam plan, czyli odczyt Parquet, <code>filter</code>, <code>groupBy</code> i suma, dał od jednego do pięciu:`),
        plan(printed(jobs.output!), 'Wydruk labu lazy_lab.py'),
        p(`<b>AQE</b> (Adaptive Query Execution) to mechanizm, który poprawia plan w trakcie wykonania, kiedy Spark zna już prawdziwe rozmiary danych. W Apache Spark jest domyślnie włączony od wersji 3.2.0. Z AQE Spark wykonuje plan kawałkami, żeby po każdym kawałku poprawić resztę. Każdy kawałek bywa osobnym jobem.`),
        h3('Skąd pięć jobów bez AQE'),
        p(`<code>show()</code> wyświetla do 20 wierszy i potrzebuje do tego 21, więc nie liczy wszystkiego naraz. Najpierw sprawdza jedną partycję wyniku. Gdy wierszy jest za mało, sięga po kolejne, za każdym razem cztery razy więcej (<code>spark.sql.limit.scaleUpFactor = 4</code>). Każda próba to osobny job.`),
        p(`Po shuffle'u było 200 partycji, a wynik miał tylko 3 wiersze. Spark musiał więc przejść wszystkie partycje: 1, 4, 16, 64 i resztę. Pięć prób, pięć jobów. Lab sprawdził to dla czterech liczb partycji:`),
        table(
          [`Partycje po shuffle'u`, 'Joby w show() bez AQE'],
          [
            ['1', '1'],
            ['5', '2'],
            ['21', '3'],
            ['200', '5']
          ],
          'Lokalny test, lazy_conditions_lab.py.'
        ),
        p(`To wyjaśnienie przewidziało wszystkie cztery liczby. W dokumentacji użytkownika nie ma jednak opisu tego mechanizmu, więc jest to wniosek z eksperymentu, a nie udokumentowana reguła.`),
        p(`Zdanie, które się broni: akcja uruchamia wykonanie planu. Ile to jobów, zależy od planu, wersji i konfiguracji. Konkretne liczby z tego testu na innej wersji albo innym planie wyjdą inne.`)
      ]
    },
    {
      id: 'w-praktyce',
      title: 'Co z tego wynika na co dzień',
      blocks: [
        p(`Lazy evaluation nie jest ciekawostką o wnętrzu Sparka. Z każdej poprzedniej części wynika jeden nawyk.`),
        list(
          `<b>Schemat podawaj jawnie</b> albo czytaj tabelę z katalogu. Zgadywanie schematu to dodatkowa praca jeszcze przed pierwszą akcją.`,
          `<b>Czytaj plan, zanim uruchomisz zapytanie na dużych danych.</b> W skanie sprawdź <code>ReadSchema</code> i <code>PushedFilters</code>. Pamiętaj, że druga linia mówi tylko, co przekazano źródłu.`,
          `<b>Układaj dane po kolumnie, po której filtrujesz.</b> Pushdown pomija tylko te grupy wierszy, których zakres na pewno nie pasuje do filtra.`,
          `<b>Wynik używany przez kilka akcji cache'uj, a wynik, który ma przetrwać, zapisuj.</b> Cache jest tymczasowy i wypełnia się tym, co akcja policzyła.`,
          `<b>Przyczyny błędu w danych szukaj tam, gdzie wyrażenie powstało.</b> Akcja, przy której błąd wyszedł, tylko uruchomiła plan.`,
          `<b>Nie zakładaj liczby jobów.</b> W Spark UI jedna akcja może być kilkoma jobami i nie jest to objaw błędu.`
        ),
        known(
          'W dbt i SQL: ten sam model',
          `Jeśli na co dzień pracujesz w SQL i dbt, ten temat przenosi się prawie wprost. Model dbt to definicja i nic się nie dzieje, dopóki coś go nie zmaterializuje. Widok liczy się przy zapytaniu i DataFrame zachowuje się jak ten widok. Odpowiednikiem tabeli jest zapis wyniku.`,
          `Różnica, o której trzeba pamiętać: cache to tylko tymczasowa kopia na czas sesji, a nie trzeci rodzaj materializacji.`
        )
      ]
    }
  ],
  keyPoints: [
    `<b>DataFrame to plan, a nie dane.</b> Transformacja dopisuje krok do planu i zwraca nowy DataFrame. Akcja żąda wyniku i dopiero ona uruchamia wykonanie.`,
    `<b>Spark czeka celowo.</b> Python podaje zapytanie po kawałku, więc tylko odkładając pracę, Spark może zobaczyć całość i zoptymalizować ją tak jak silnik SQL.`,
    `<b>Leniwość nie jest absolutna.</b> Schemat Spark potrafi odczytać od razu z opisu pliku Parquet. <code>inferSchema</code> dla CSV czyta dane, a <code>pivot</code> bez listy wartości liczy już przy definicji.`,
    `<b>Column pruning i predicate pushdown to dwie główne korzyści.</b> Pierwszą sprawdzasz w <code>ReadSchema</code>. Druga jest widoczna w <code>PushedFilters</code>, ale ta linia mówi tylko, co przekazano źródłu.`,
    `<b>Pushdown pomaga, gdy dane są ułożone po kolumnie z filtra.</b> W lokalnym teście skan oddał 46 138 wierszy dla danych posortowanych i 400 000 dla nieposortowanych, przy identycznym <code>PushedFilters</code>.`,
    `<b>Bez cache kolejna akcja może policzyć część albo całość planu od nowa.</b> W lokalnym teście trzy akcje przepuściły 9 wierszy przez filtr 27 razy. Wyjątek to ponowne użycie wyników shuffle'u.`,
    `<b>cache() to tymczasowa kopia.</b> Jest leniwy, wypełnia się partycjami, może zostać usunięty z pamięci, a wtedy Spark liczy od nowa. Wynik, który ma przetrwać, zapisuje się do tabeli.`,
    `<b>Błąd planu wychodzi od razu, błąd danych przy akcji.</b> W Spark Classic zła nazwa kolumny daje błąd przy definicji. Zły rzut daje błąd dopiero wtedy, gdy akcja go wyliczy. W Spark Connect także sprawdzenie nazw jest odłożone.`,
    `<b>Akcja uruchamia wykonanie planu, a nie „jeden job”.</b> W lokalnym teście to samo <code>show()</code> dało 2 joby z AQE i 5 bez.`
  ],
  glossary: [
    { term: 'Akcja', def: 'Operacja, która żąda wyniku i uruchamia wykonanie planu, na przykład <code>show</code>, <code>count</code>, <code>collect</code> albo zapis.' },
    { term: 'AQE (Adaptive Query Execution)', def: 'Mechanizm, który poprawia plan w trakcie wykonania, kiedy Spark zna już prawdziwe rozmiary danych. W Apache Spark domyślnie włączony od wersji 3.2.0.' },
    { term: 'cache()', def: 'Prośba o zapamiętanie wyniku DataFrame na czas sesji. Leniwa: dane trafiają do cache przy akcji, partycja po partycji. Spark może je usunąć z pamięci i policzyć od nowa.' },
    { term: 'Column pruning', def: 'Wycinanie niepotrzebnych kolumn. Optymalizator ustala, których kolumn zapytanie naprawdę potrzebuje, i tylko o nie prosi źródło.' },
    { term: 'DataFrame', def: 'Tabela z nazwanymi kolumnami opisana planem: skąd wziąć dane i co z nimi zrobić. Sam nie przechowuje wyniku.' },
    { term: 'explain()', def: 'Metoda DataFrame, która wypisuje plan zapytania jeszcze przed wykonaniem.' },
    { term: 'Job', def: 'Porcja pracy, którą Spark faktycznie wysyła do wykonania, zwykle w odpowiedzi na akcję. Każdy job widać w Spark UI.' },
    { term: 'Lazy evaluation', def: 'Strategia odkładania przetwarzania wierszy do chwili, gdy akcja zażąda wyniku. Dzięki niej Spark widzi całe zapytanie przed wykonaniem.' },
    { term: 'Optymalizator', def: 'Część Sparka, która przepisuje plan na równoważny, ale tańszy: wycina kolumny, przesuwa filtry bliżej źródła, dopisuje brakujące warunki.' },
    { term: 'Parquet', def: 'Format pliku, w którym dane leżą kolumnami. Na końcu pliku jest opis zawartości: kolumny, typy i statystyki grup wierszy.' },
    { term: 'Partycja', def: 'Kawałek danych, który Spark liczy osobno. To nie to samo co partycja tabeli w hurtowni.' },
    { term: 'Plan fizyczny', def: 'Opis tego, jakimi operacjami Spark policzy zapytanie. Zaczyna się od skanu źródła.' },
    { term: 'Plan logiczny', def: 'Opis tego, co trzeba policzyć: źródło, filtry, wybór kolumn, agregacje. Czyta się go od dołu.' },
    { term: 'Predicate pushdown', def: 'Przekazanie warunku filtra do źródła danych, żeby mogło odrzucić część danych przed oddaniem ich Sparkowi. Czy cokolwiek zostanie pominięte, zależy od źródła i ułożenia danych.' },
    { term: 'PushedFilters', def: 'Linia skanu w planie fizycznym. Wymienia warunki przekazane źródłu. Nie mówi, ile danych pominięto.' },
    { term: 'ReadSchema', def: 'Linia skanu w planie fizycznym. Wymienia kolumny, o które Spark poprosił plik.' },
    { term: 'Row group', def: 'Grupa wierszy w pliku Parquet, zapisana jako całość. Plik może przechowywać dla niej najmniejszą i największą wartość każdej kolumny.' },
    { term: 'Schemat', def: 'Lista kolumn i ich typów. Spark potrzebuje jej, żeby sprawdzić plan, zanim dotknie danych.' },
    { term: 'Shuffle', def: 'Przetasowanie wierszy między partycjami, na przykład po to, żeby te same klucze spotkały się w jednym miejscu. Jego wynik trafia do plików na dysku.' },
    { term: 'Spark Connect', def: 'Sposób łączenia się ze Sparkiem, w którym Twój program jest klientem i wysyła plan do serwera. Sprawdzenie planu jest odłożone do akcji albo do pytania o schemat.' },
    { term: 'Spark UI', def: 'Strona diagnostyczna działającej aplikacji Sparka. Pokazuje joby, ich etapy i plany zapytań.' },
    { term: 'Transformacja', def: 'Operacja, która dopisuje krok do planu i zwraca nowy DataFrame, na przykład <code>filter</code>, <code>select</code> albo <code>groupBy</code>.' },
    { term: 'Tryb ANSI', def: 'Ustawienie, przy którym Spark trzyma się ścisłych reguł SQL: nieudany rzut typu kończy się błędem zamiast cichego NULL.' },
    { term: 'UDF', def: 'Własna funkcja, tutaj w Pythonie, którą Spark wywołuje dla każdego wiersza. Optymalizator nie widzi, co jest w środku.' }
  ],
  misconceptions: [
    { myth: 'Transformacje wykonują się w tle, zanim wywołam akcję.', fact: 'Zwykłe transformacje nie przetwarzają wierszy, dopóki nie ma akcji. Dopisują tylko krok do planu.' },
    { myth: 'Przed akcją Spark niczego nie czyta.', fact: 'Schemat potrafi odczytać od razu z opisu pliku. <code>inferSchema</code> dla CSV czyta dane, a <code>pivot</code> bez listy wartości liczy już przy definicji.' },
    { myth: 'DataFrame to dane wczytane do pamięci.', fact: 'To plan zapytania. Wynik powstaje przy akcji i domyślnie nie jest przechowywany.' },
    { myth: 'groupBy i orderBy coś liczą, więc są akcjami.', fact: 'To transformacje. Ich koszt, często duży, pojawia się dopiero wtedy, gdy akcja wykona plan.' },
    { myth: 'Bez select Spark czyta wszystkie kolumny.', fact: 'Dla formatu kolumnowego optymalizator sam wycina zbędne kolumny. W lokalnym teście zapytanie bez <code>select</code> poprosiło plik Parquet o 3 kolumny z 4. Dla CSV Spark czyta całe linie.' },
    { myth: 'Skoro filtr jest w PushedFilters, Spark przeczytał mniej danych.', fact: 'Ta linia mówi, co przekazano źródłu. W lokalnym teście była identyczna, gdy skan oddał 46 138 wierszy i gdy oddał wszystkie 400 000.' },
    { myth: 'Każda akcja liczy wszystko od nowa.', fact: 'Może, ale nie musi. Spark bywa w stanie użyć ponownie wyników shuffle\'u, a po <code>cache()</code> czyta zapamiętane partycje.' },
    { myth: 'cache() to akcja: od razu liczy i zapisuje wynik.', fact: 'Jest leniwy. W lokalnym teście licznik po samym <code>cache()</code> pokazywał 0. Dane trafiają do cache przy akcji i tylko w tej części, którą akcja policzyła.' },
    { myth: 'cache() działa jak tabela albo jak result cache w Snowflake.', fact: 'To tymczasowa kopia na czas sesji, włączana ręcznie. Spark może ją usunąć z pamięci i policzyć od nowa. Trwały wynik daje zapis do tabeli.' },
    { myth: 'Jeśli definicja przeszła bez błędu, kod jest poprawny.', fact: 'Przy definicji Spark Classic sprawdza tylko zgodność planu ze schematem. Błąd w danych, na przykład zły rzut, wychodzi dopiero wtedy, gdy akcja wyliczy to wyrażenie.' },
    { myth: 'Zła nazwa kolumny zawsze daje błąd od razu.', fact: 'W Spark Classic tak. W Spark Connect, z którego korzysta serverless w Databricks, sprawdzenie nazw jest odłożone do akcji albo do pytania o schemat.' },
    { myth: 'Jedna akcja to zawsze jeden job.', fact: 'Akcja uruchamia wykonanie planu. Liczba jobów zależy od planu, wersji i konfiguracji. W lokalnym teście to samo <code>show()</code> dało 2 joby z AQE i 5 bez.' }
  ],
  sourcesNote: 'Fakty z dokumentacji i wyniki labów są spisane w docs/verified-facts.md: sekcja „Pomiary lokalne” (lazy_lab.py, lazy_conditions_lab.py, pushdown_lab.py; PySpark 4.0.1 i 4.3.0, local[3], ustawienia domyślne) oraz sekcja „Dokumentacja”. Strony Apache Spark były w dniu sprawdzenia dokumentacją wersji 4.3.0. Strony Databricks i Snowflake nie mają numeru wersji, więc obowiązuje data sprawdzenia.',
  sources: [
    { label: 'Spark: RDD Programming Guide', url: 'https://spark.apache.org/docs/latest/rdd-programming-guide.html' },
    { label: 'PySpark: DataFrame.cache', url: 'https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.cache.html' },
    { label: 'Spark: Eager vs Lazy, Spark Connect vs Spark Classic', url: 'https://spark.apache.org/docs/latest/spark-connect-gotchas.html' },
    { label: 'Spark: Performance Tuning', url: 'https://spark.apache.org/docs/latest/sql-performance-tuning.html' },
    { label: 'Spark: Submitting Applications', url: 'https://spark.apache.org/docs/latest/submitting-applications.html' },
    { label: 'Databricks: Serverless limitations', url: 'https://docs.databricks.com/aws/en/compute/serverless/limitations' },
    { label: 'Snowflake: Micro-partitions & Data Clustering', url: 'https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions' },
    { label: 'Snowflake: Using Persisted Query Results', url: 'https://docs.snowflake.com/en/user-guide/querying-persisted-results' },
    { label: 'Snowflake: Query Profile', url: 'https://docs.snowflake.com/en/user-guide/ui-snowsight-activity' }
  ]
};
