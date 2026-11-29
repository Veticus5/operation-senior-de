import * as lesson from '../../spark/lazy-evaluation/lesson';
import { deeper, figure, h3, known, list, p, plan, python, table, warn } from '../blocks';
import type { KbSection } from '../types';
import { ENV, lab, part, subs } from './example';

/** Części 6–7: co się dzieje przy drugiej akcji i czym jest cache. */

/** Wydruk labu bez znaczników, którymi lekcja wyróżnia liczby. */
const printed = (output: string) => output.replace(/<[^>]+>/g, '');
const recountOutput = printed(lesson.experiments[2].output!);
const [first, second, third] = lab.recount;
const [afterCache, ...cachedRuns] = lab.recountCached;
const actions = ['show()', 'count()', 'show()'];
const n = subs.length;

export const reuse: KbSection[] = [
  {
    id: 'druga-akcja',
    title: 'Druga akcja: przepis, a nie gotowe danie',
    blocks: [
      p(`Plan jest wykonywany przy akcji. A co się stanie, gdy na tym samym DataFrame wywołasz drugą akcję?`),
      p(`W pandas to pytanie nie ma sensu: dane leżą w pamięci, więc drugie spojrzenie nic nie kosztuje. W Sparku DataFrame to przepis, o czym była część ${part('transformacje-akcje')}. Prosisz o danie drugi raz, więc kuchnia gotuje drugi raz. Domyślnie Spark nie przechowuje wyniku pierwszej akcji.`),
      p(`Łatwo to przeoczyć, bo wynik za każdym razem jest ten sam. Różnicę widać dopiero w czasie i na rachunku. Żeby zobaczyć ją czarno na białym, trzeba policzyć, ile razy Spark dotknął wierszy.`),
      h3('Eksperyment z licznikiem'),
      p(`W labie filtr przechodzi przez <b>UDF</b>, czyli własną funkcję Pythona, którą Spark wywołuje dla każdego wiersza. Funkcja <code>seen()</code> nie robi nic poza zwiększaniem licznika i oddaniem wartości bez zmian. Plik to nasze ${n} subskrypcji, zapisane w jednej <b>partycji</b>, czyli w jednym kawałku danych, który Spark liczy jako całość.`),
      python(`df = (\n    subs.filter(\n        seen(col("status")) == "active"\n    )\n    .groupBy("publisher_id")\n    .count()\n)\ndf.show()\ndf.count()\ndf.show()\nprint(counter.value)`),
      list(
        `<code>seen(col("status"))</code>: każdy wiersz, który dochodzi do filtra, zwiększa licznik o 1.`,
        `<code>groupBy(...).count()</code> to nadal transformacja. Do tej linii nic się nie wykonało.`,
        `Potem są trzy akcje na tym samym <code>df</code>. Na końcu czytamy licznik.`
      ),
      p(`Gdyby Spark pamiętał wynik, licznik zatrzymałby się na ${n}. W lokalnym teście (${ENV}, bez cache) licznik pokazał kolejno ${first}, ${second} i ${third}.`),
      figure(`Ilustracja. Wynik lokalnego testu: trzy akcje na tym samym DataFrame bez cache, każda wykonuje plan od odczytu pliku.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Licznik wierszy, które przeszły przez filtr',
            steps: lab.recount.map((value, i) => ({ name: `${i + 1}. ${actions[i]}`, where: `plan od źródła, licznik ${value}`, hot: false }))
          }
        ]
      }),
      p(`Każda z trzech akcji zbudowała własne zapytanie i wykonała plan od źródła: odczyt pliku, filtr, grupowanie. Oto wydruk labu dla dwóch akcji i dla dwóch wariantów, o których za chwilę.`),
      plan(recountOutput, 'Wydruk labu lazy_lab.py'),
      h3('Dlaczego to ma znaczenie'),
      p(`Na ${n} wierszach to ciekawostka. W prawdziwym potoku wygląda to tak: budujesz DataFrame po drogim joinie, wywołujesz <code>count()</code>, żeby zapisać liczbę wierszy w logu, a potem zapisujesz wynik do tabeli. To dwie akcje, więc join może się wykonać dwa razy. Nikt tego nie zamówił i nic w kodzie tego nie zdradza.`),
      h3('Reguła ma wyjątek'),
      p(`Ostatnia linia wydruku łamie regułę: powtórzone <code>collect()</code> dało ${n} i ${n}, a nie ${n} i ${2 * n}. Spark potrafił użyć ponownie części pracy z pierwszej akcji. Dzieje się tak tylko w wąskim przypadku, opisanym w ramce niżej.`),
      p(`Dlatego dokumentacja mówi ostrożnie, że wynik „may be recomputed” przy każdej akcji. Zdanie, które się broni: bez cache kolejna akcja może policzyć część albo całość planu od nowa. Jeśli wynik ma być policzony raz, trzeba o to poprosić. O tym jest następna część.`),
      known(
        'W Snowflake',
        `W Snowflake powtórzone, identyczne zapytanie często wraca natychmiast, bo usługa sama pamięta wynik (result cache). Po latach w hurtowni łatwo więc założyć, że drugie pytanie o to samo nic nie kosztuje.`,
        `Analogia tutaj zawodzi: sam Apache Spark takiego automatu nie ma. To wniosek z dokumentacji, która mówi, że wynik może być liczony od nowa przy każdej akcji, a nie cytat z niej.`
      ),
      deeper(
        `Wyjątek: ponowne użycie wyników shuffle'u`,
        `<code>groupBy</code> wymaga <b>shuffle'u</b>, czyli przetasowania wierszy tak, żeby te same klucze spotkały się w jednym miejscu. Wynik shuffle'u ląduje w plikach na dysku. Przy drugim <code>collect()</code> Spark użył tych plików ponownie i pominął etap pracy (stage), który je wytworzył. W Spark UI było widać jeden etap wykonany i jeden pominięty.`,
        `Osobny lab warunków, <code>lazy_conditions_lab.py</code>, pokazał, jak wąski jest ten wyjątek. Ponowne użycie zadziałało tylko w jednym przypadku: powtórzone <code>collect()</code> na tym samym obiekcie DataFrame, w planie z shuffle'em.`,
        `Od nowa liczyły (${n}, potem ${2 * n}): <code>show()</code> dwa razy, <code>count()</code> dwa razy oraz <code>show()</code> i <code>count()</code>, bo te akcje budują pod spodem nowe zapytanie. Od nowa liczył też <code>collect()</code> na DataFrame pochodnym, zbudowanym na tym samym planie, i każdy plan bez shuffle'u, także z powtórzonym <code>collect()</code>.`
      ),
      warn(
        'Licznik w UDF to narzędzie do nauki',
        `Na klastrze, czyli na wielu maszynach, ponowione zadania mogą taki licznik zawyżyć. Liczba wywołań UDF nie jest też przez Sparka gwarantowana: optymalizator może wywołania wyeliminować albo powtórzyć. W potoku produkcyjnym nie opieraj na nim logiki.`
      )
    ]
  },
  {
    id: 'cache',
    title: 'cache(): odłożyć porcję na później',
    blocks: [
      p(`Jeśli jeden wynik zasila kilka akcji, możesz poprosić Sparka, żeby go zapamiętał. Kuchnia gotuje raz, a porcje odkłada do lodówki.`),
      python(`df.cache()\ndf.show()\ndf.count()\ndf.show()`),
      p(`W teście z licznikiem po samym <code>cache()</code> było ${afterCache}, a po kolejnych trzech akcjach ${cachedRuns.join(', ').replace(/, (\d+)$/, ' i $1')}. Pierwsza akcja policzyła dane i wypełniła cache, następne czytały już z niego.`),
      table(
        ['Akcja', 'Licznik bez cache', 'Licznik z cache()'],
        actions.map((action, i) => [`${i + 1}. <code>${action}</code>`, String(lab.recount[i]), String(cachedRuns[i])]),
        `Lokalny test lazy_lab.py: ${n} wierszy w jednej partycji. Po samym cache(), przed pierwszą akcją, licznik pokazywał ${afterCache}.`
      ),
      p(`Lodówka to dobra intuicja także dlatego, że od razu widać ograniczenia: trzeba najpierw ugotować, miejsca jest mało, a jedzenie nie leży tam wiecznie. Cztery własności odróżniają cache od tabeli. Liczby pochodzą z lokalnego testu <code>lazy_conditions_lab.py</code> (${ENV}).`),
      h3('1. Jest leniwy'),
      p(`Samo wywołanie <code>cache()</code> niczego nie liczy. Zaznacza tylko, co zapamiętać. Dane trafiają do cache dopiero przy akcji, dlatego licznik po samym <code>cache()</code> pokazał ${afterCache}.`),
      h3('2. Wypełnia się kawałkami'),
      p(`W cache trafia to, co akcja faktycznie policzyła, a nie cały wynik. Widać to na tych samych ${n} wierszach zapisanych w ${lab.cachePartitions} partycjach.`),
      figure(`Ilustracja. Wynik lokalnego testu: stan cache po kolejnych krokach na pliku w ${lab.cachePartitions} partycjach.`, {
        kind: 'stacks',
        columns: lab.cacheFill.map(step => ({
          label: `Po ${step.after}: licznik ${step.counter}`,
          layers: Array.from({ length: lab.cachePartitions }, (_, i) => ({ name: `part. ${i + 1}`, text: i < step.cached ? 'w cache' : step.cached === 0 ? 'pusta' : 'jeszcze nie policzona' }))
        }))
      }),
      p(`<code>take(1)</code> potrzebuje jednego wiersza, więc Spark policzył i zapamiętał 1 partycję z 3 (licznik 3). Dopiero <code>count()</code>, które musi przejść wszystko, dopełniło resztę (licznik 9, 3 z 3). W pierwszym teście wszystko poszło gładko tylko dlatego, że plik miał jedną partycję i pierwsze <code>show()</code> policzyło ją w całości.`),
      h3('3. Nie jest trwały'),
      p(`Cache żyje w pamięci i na dyskach maszyn, które liczą, i tylko na czas sesji. Według dokumentacji Spark sam usuwa najdawniej używane partycje, gdy brakuje miejsca. Utraconą partycję liczy od nowa z planu, więc wynik pozostaje poprawny, ale praca wraca. Po <code>unpersist()</code>, czyli ręcznym opróżnieniu cache, licznik w labie znów urósł o 9.`),
      h3('4. Spark rozpoznaje go po planie'),
      p(`Cache nie jest przypisany do nazwy zmiennej. DataFrame pochodny, zbudowany na zapamiętanym, czytał z cache. Identyczny plan zbudowany od zera w innej zmiennej też w niego trafił.`),
      h3('Cache czy zapis'),
      table(
        ['', 'cache() i persist()', 'Zapis do tabeli'],
        [
          ['Jak długo żyje', 'do końca sesji albo do usunięcia z pamięci', 'trwale'],
          ['Kto może czytać', 'ta sama sesja Sparka', 'także inne programy i sesje'],
          ['Gdy dane znikną', 'Spark liczy je od nowa z planu', 'wynik nie zależy już od planu']
        ],
        'cache() to persist() z domyślnym poziomem przechowywania.'
      ),
      p(`Reguła: cache dla wyniku, którego używa kilka akcji w jednym programie. Zapis do tabeli dla wszystkiego, co ma przetrwać. I nie warto cache'ować na zapas: zapamiętane dane zajmują pamięć, której potrzebują też obliczenia.`),
      known(
        'W Snowflake i w dbt',
        `Snowflake ma result cache: potrafi oddać wynik identycznego zapytania bez liczenia, sam z siebie. W dbt wynik utrwalasz materializacją <code>table</code>.`,
        `<code>cache()</code> nie jest odpowiednikiem żadnej z tych rzeczy i tu analogia się kończy. Od result cache różni go to, że włączasz go ręcznie, dla wskazanego DataFrame. Od tabeli to, że znika z końcem sesji i może zniknąć wcześniej. Odpowiednikiem materializacji <code>table</code> jest zapis wyniku.`
      ),
      deeper(
        'persist() i poziomy przechowywania',
        `<code>cache()</code> to skrót od <code>persist()</code> z domyślnym poziomem przechowywania. Dla DataFrame jest nim <code>MEMORY_AND_DISK_DESER</code>: dane trafiają do pamięci, a to, co się nie mieści, na dysk. <code>persist()</code> pozwala wybrać inny poziom.`,
        `Zakres: lab uruchamia klasycznego PySparka na jednej maszynie. Na klastrze cache leży na executorach, czyli na procesach, które wykonują obliczenia. Gdy klaster traci maszynę, jej część cache przepada, a Spark liczy ją od nowa z planu.`
      )
    ]
  }
];
