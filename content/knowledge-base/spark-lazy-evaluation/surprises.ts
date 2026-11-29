import * as lesson from '../../spark/lazy-evaluation/lesson';
import { deeper, h3, known, list, p, plan, python, table, warn } from '../blocks';
import type { KbSection } from '../types';
import { ENV, lab, part, type PartId } from './example';

/** Części 8–10: dwie niespodzianki leniwego wykonania (błędy i joby) oraz nawyki, które z całości wynikają. */

/** Wydruki labu bez znaczników, którymi lekcja wyróżnia liczby. */
const printed = (output: string) => output.replace(/<[^>]+>/g, '');
const errorsOutput = printed(lesson.experiments[3].output!);
const jobsOutput = printed(lesson.experiments[4].output!);
const at = (...ids: PartId[]) => ids.map(part).join(', ');

export const surprises: KbSection[] = [
  {
    id: 'bledy',
    title: 'Kiedy zobaczysz błąd',
    blocks: [
      p(`Odkładanie pracy przesuwa też błędy. To jedna z rzeczy, które najbardziej mylą w pierwszych tygodniach ze Sparkiem: komunikat pojawia się w zupełnie innym miejscu niż linijka, która zawiniła.`),
      p(`Poniżej trzy wiersze danych. W jednym z nich jest wartość <code>"abc"</code>, którą kod próbuje zamienić na liczbę.`),
      python(`rows = [\n    ("1", "10"), ("2", "abc"), ("3", "30")\n]\nraw = spark.createDataFrame(\n    rows, "id string, amount_str string"\n)\ntyped = raw.withColumn(\n    "amount",\n    col("amount_str").cast("int"),\n)\nbig = typed.filter(col("amount") > 5)\nprint("zdefiniowane")\nbig.show()`),
      list(
        `<code>createDataFrame</code> tworzy małą tabelę z dwiema kolumnami tekstowymi.`,
        `<code>withColumn</code> z <code>cast("int")</code> dodaje kolumnę <code>amount</code>: tekst zamieniony na liczbę. To tutaj siedzi problem.`,
        `<code>filter</code> zostawia kwoty większe od 5. Potem <code>print</code> i akcja <code>show()</code>.`
      ),
      p(`W pandas program zatrzymałby się na linijce z rzutem. Tutaj wypisze „zdefiniowane” i zatrzyma się dopiero na <code>show()</code>. Oto wydruk labu dla tego przypadku i dla literówki w nazwie kolumny z części ${part('przed-akcja')} (${ENV}).`),
      plan(errorsOutput, 'Wydruk labu lazy_lab.py'),
      p(`To dwa różne rodzaje błędów i każdy wychodzi w innym momencie.`),
      list(
        `<b>Błąd w planie.</b> Literówkę w nazwie kolumny Spark złapał od razu, bo już przy definicji sprawdza, czy plan zgadza się ze schematem.`,
        `<b>Błąd w danych.</b> Linijka z <code>cast</code> przeszła, bo tylko dopisała krok do planu. Wartość <code>"abc"</code> została dotknięta dopiero wtedy, gdy dane popłynęły, czyli przy akcji.`
      ),
      p(`Skutek praktyczny: szukając przyczyny, patrz na miejsce, w którym wyrażenie powstało, a nie na akcję, która je uruchomiła. Akcja jest tylko posłańcem.`),
      known(
        'W Snowflake',
        `Te dwa rodzaje błędów znasz z hurtowni. Zła nazwa kolumny wychodzi przy kompilacji zapytania, zanim cokolwiek się policzy. Zła wartość w danych wychodzi w trakcie wykonania, gdy silnik trafi na wadliwy wiersz.`,
        `Analogia kończy się na odległości. W SQL oba błędy dostajesz po wysłaniu jednego zapytania i oba dotyczą tego zapytania. W Sparku między linijką z rzutem a akcją może być sto linii kodu, kilka funkcji i kilka plików.`
      ),
      h3('Błąd w danych może nie wyjść wcale'),
      p(`Jest jeszcze jedna konsekwencja, mniej oczywista. Optymalizator wycina wszystko, czego akcja nie potrzebuje. Jeśli wytnie kolumnę z wadliwym rzutem, rzut nigdy się nie wykona.`),
      table(
        ['Akcja', 'Czy potrzebuje kolumny amount', 'Wynik'],
        lab.castOutcomes,
        'Lokalny test lazy_conditions_lab.py, ten sam DataFrame z wadliwym rzutem, tryb ANSI włączony.'
      ),
      p(`Do policzenia wierszy i do odczytania samego <code>id</code> kolumna <code>amount</code> nie jest potrzebna. Wartość <code>"abc"</code> nie została więc dotknięta i błędu nie było. Wniosek: to, że akcja przeszła, nie dowodzi, że dane są poprawne. Dowodzi tylko, że poprawne są te wyrażenia, które ta akcja musiała wyliczyć.`),
      warn(
        'Na serverless w Databricks literówka też wychodzi późno',
        `Wszystko wyżej dotyczy klasycznego PySparka (Spark Classic). Jest też Spark Connect: wariant, w którym Twój program jest tylko klientem i wysyła plan do serwera. Według dokumentacji sprawdzenie planu jest tam odłożone, więc zła nazwa kolumny wychodzi dopiero przy akcji albo przy pytaniu o schemat.`,
        `Serverless w Databricks, czyli compute zarządzany w całości przez platformę, udostępnia tylko API Spark Connect. Tego wariantu lab nie uruchamia, więc to informacja z dokumentacji, a nie wynik testu.`
      ),
      deeper(
        'Tryb ANSI i try_cast',
        `To, że nieudany rzut kończy się błędem, wynika z <b>trybu ANSI</b>. To ustawienie, przy którym Spark trzyma się ścisłych reguł SQL. Według dokumentacji Apache Spark jest domyślnie włączone i tak było w labie.`,
        `Z wyłączonym ANSI ten sam kod nie zgłosił w labie błędu i zwrócił <code>NULL</code>. To samo daje funkcja <code>try_cast</code>, która przy włączonym ANSI zamienia wadliwą wartość na <code>NULL</code> zamiast przerywać zapytanie. Cicha zamiana na NULL bywa gorsza niż błąd, więc warto wiedzieć, w którym trybie działa Twój job.`
      )
    ]
  },
  {
    id: 'joby',
    title: 'Jedna akcja to nie zawsze jeden job',
    blocks: [
      p(`Uruchamiasz jedno <code>show()</code>, otwierasz Spark UI i widzisz dwa joby. Czy coś poszło źle? Nie. Ale żeby to wiedzieć, trzeba rozdzielić dwa pojęcia, które łatwo skleić.`),
      list(
        `<b>Akcja</b> to Twoje żądanie wyniku: jedna linijka kodu.`,
        `<b>Job</b> to porcja pracy, którą Spark faktycznie wysyła do wykonania na maszynach. Jedna akcja może potrzebować kilku takich porcji.`
      ),
      p(`W lokalnym teście (${ENV}) ten sam plan, czyli odczyt Parquet, <code>filter</code>, <code>groupBy</code> i agregacja, dał od jednego do pięciu jobów. Zależało to od akcji i od jednego ustawienia.`),
      plan(jobsOutput, 'Wydruk labu lazy_lab.py'),
      h3('AQE: plan poprawiany w trakcie'),
      p(`Ustawienie z wydruku to <b>AQE</b>, Adaptive Query Execution. Intuicja: kierowca, który nie trzyma się sztywno trasy wyznaczonej przed wyjazdem, tylko po każdym odcinku sprawdza korki i poprawia resztę drogi.`),
      p(`Optymalizator z części ${part('plan-po-optymalizacji')} planuje przed wykonaniem i musi szacować, ile danych będzie na każdym etapie. AQE poprawia plan w trakcie wykonania, kiedy Spark zna już prawdziwe rozmiary. Żeby to było możliwe, Spark wykonuje plan kawałkami i po każdym kawałku poprawia resztę. Każdy kawałek bywa osobnym jobem. W teście jedno <code>show()</code> z AQE dało dwa.`),
      p(`Zdanie „jedna akcja to jeden job” jest więc za proste. Zdanie, które się broni: akcja uruchamia wykonanie planu. Ile to jobów, zależy od planu, wersji i konfiguracji. Konkretne liczby z tego testu na innej wersji albo innym planie wyjdą inne.`),
      p(`Co z tego wynika w praktyce: kilka jobów po jednej akcji to normalny widok w Spark UI, a nie objaw błędu. Gdy szukasz przyczyny wolnego zapytania, patrz na plan i czas, a nie na liczbę jobów.`),
      known(
        'W Snowflake',
        `W Query Profile jedno zapytanie to jeden wykres operatorów. Odpowiednikiem w Sparku jest plan zapytania w zakładce SQL w Spark UI.`,
        `Analogia kończy się poziom niżej. Spark UI pokazuje też joby, czyli to, jak silnik pociął wykonanie tego planu na porcje. W Snowflake tego poziomu nie widać.`
      ),
      h3('Głębiej: skąd pięć jobów bez AQE'),
      p(`Wiersz <code>AQE=false</code> wygląda dziwniej niż wiersz z AQE: <code>count()</code> i <code>collect()</code> to jeden job, a <code>show()</code> aż pięć. Wyjaśnienie siedzi w samym <code>show()</code>.`),
      p(`<code>show()</code> wyświetla do 20 wierszy i potrzebuje do tego 21, więc nie liczy wszystkiego naraz. Najpierw sprawdza jedną partycję wyniku. Gdy wierszy jest za mało, sięga po kolejne, za każdym razem cztery razy więcej (<code>spark.sql.limit.scaleUpFactor = ${lab.scaleUpFactor}</code>). Każda próba to osobny job.`),
      p(`Po shuffle'u, czyli po przetasowaniu wierszy przy <code>groupBy</code>, było 200 partycji, a wynik miał tylko 3 wiersze. Spark musiał więc przejść wszystkie partycje: 1, 4, 16, 64 i resztę. Pięć prób, pięć jobów. Lab sprawdził to dla czterech liczb partycji:`),
      table([`Partycje po shuffle'u`, 'Joby w show() bez AQE'], lab.showJobs.map(([partitions, jobs]) => [String(partitions), String(jobs)]), 'Lokalny test, lazy_conditions_lab.py.'),
      p(`To wyjaśnienie przewidziało wszystkie cztery liczby. W dokumentacji użytkownika nie ma jednak opisu tego mechanizmu, więc jest to wniosek z eksperymentu, a nie udokumentowana reguła.`),
      deeper(
        'AQE: zakres',
        `W Apache Spark AQE jest domyślnie włączone od wersji 3.2.0. Liczby z wydruku dotyczą jednego małego pliku i jednej maszyny. Pokazują mechanizm i nie są regułą.`
      )
    ]
  },
  {
    id: 'w-praktyce',
    title: 'Co z tego wynika na co dzień',
    blocks: [
      p(`Lazy evaluation nie jest ciekawostką o wnętrzu Sparka. Z każdej poprzedniej części wynika jeden nawyk.`),
      table(
        ['Co już wiesz', 'Nawyk', 'Część'],
        [
          ['Schemat Spark ustala przed akcją, czasem czytając dane', '<b>Podawaj schemat jawnie</b> albo czytaj tabelę z katalogu', at('przed-akcja')],
          ['Optymalizator wycina kolumny, a plan da się obejrzeć przed wykonaniem', '<b>Czytaj plan</b>, zanim uruchomisz zapytanie na dużych danych. W skanie sprawdź <code>ReadSchema</code>', at('plan-po-optymalizacji')],
          ['Pushdown pomija tylko grupy, których zakres na pewno nie pasuje', '<b>Układaj dane</b> po kolumnie, po której filtrujesz. <code>PushedFilters</code> mówi tylko, co przekazano', at('predicate-pushdown')],
          ['Bez cache kolejna akcja może liczyć od nowa', '<b>Licz akcje</b> na jednym DataFrame. Wynik używany kilka razy cache\'uj', at('druga-akcja', 'cache')],
          ['Cache jest tymczasowy i wypełnia się tym, co akcja policzyła', '<b>Zapisuj</b> to, co ma przetrwać', at('cache')],
          ['Błąd w danych wychodzi przy akcji albo wcale', '<b>Szukaj przyczyny</b> tam, gdzie wyrażenie powstało', at('bledy')],
          ['Jedna akcja może być kilkoma jobami', '<b>Nie zakładaj liczby jobów.</b> To nie objaw błędu', at('joby')]
        ],
        'Siedem nawyków i części, z których wynikają. To ocena praktyczna, a nie lista z dokumentacji.'
      ),
      h3('Ściąga: to, co znasz, i jego odpowiednik'),
      p(`Na koniec analogie, które pojawiały się w rozdziale, zebrane w jednym miejscu. Każda jest dobrym punktem wejścia i każda gdzieś się kończy.`),
      table(
        ['Znasz', 'W Sparku', 'Gdzie analogia się kończy', 'Część'],
        [
          ['DataFrame w pandas', 'DataFrame w PySparku', 'pandas trzyma dane i liczy od razu. Spark trzyma plan i liczy przy akcji', at('linijka-po-linijce', 'transformacje-akcje')],
          ['Model dbt, zwłaszcza ephemeral', 'Transformacje i pośrednie DataFrame\'y', 'DataFrame istnieje tylko w Twojej sesji', at('transformacje-akcje')],
          ['<code>dbt run</code>', 'Akcja', 'Akcji na jednym planie bywa kilka i każda może liczyć od nowa', at('transformacje-akcje', 'druga-akcja')],
          ['Optymalizator Snowflake i <code>EXPLAIN</code>', 'Optymalizator Sparka i <code>explain()</code>', 'Część decyzji o wykonaniu jest w Sparku Twoja', at('plan-po-optymalizacji')],
          ['Pruning mikropartycji', 'Predicate pushdown na row groups', 'Statystyki są opcjonalne i siedzą w każdym pliku osobno', at('predicate-pushdown')],
          ['Result cache', '<code>cache()</code>', 'Włączasz go ręcznie, żyje do końca sesji i może zniknąć wcześniej', at('cache')],
          ['Błąd kompilacji i błąd wykonania', 'Błąd planu i błąd danych', 'W Sparku dzieli je czas i miejsce w kodzie', at('bledy')],
          ['Query Profile', 'Plan w Spark UI', 'Spark UI pokazuje też joby, a jedna akcja może mieć ich kilka', at('joby')]
        ],
        'Analogie jako punkt wejścia. Mechanizmy nie są identyczne.'
      ),
      known(
        'W dbt i SQL: ten sam model myślenia',
        `Jeśli na co dzień pracujesz w SQL i dbt, ten temat przenosi się prawie wprost. Model dbt to definicja i nic się nie dzieje, dopóki coś go nie zmaterializuje. Widok liczy się przy zapytaniu i DataFrame zachowuje się jak ten widok. Odpowiednikiem tabeli jest zapis wyniku.`,
        `Analogia kończy się na cache: to tylko tymczasowa kopia na czas sesji, a nie trzeci rodzaj materializacji.`
      ),
      p(`Jeśli z całego rozdziału ma zostać jedno zdanie, to to: DataFrame jest przepisem, a nie daniem. Reszta, czyli plan, pruning, pushdown, ponowne liczenie, cache i późne błędy, z niego wynika.`)
    ]
  }
];
