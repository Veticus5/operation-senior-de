import { deeper, h3, known, list, p, python, table, tables } from '../blocks';
import type { KbMiniTable, KbSection } from '../types';
import { allOrders, chunks, chunksOf, dailyRevenue, fit, paidCount, part, partialCount, partialSums, type Chunk } from './example';

/** Części 1–2: skąd bierze się problem i jaka praca spada na silnik rozproszony. */

const chunkTable = (c: Chunk): KbMiniTable => ({
  name: `kawałek ${c.name}`,
  key: ['id'],
  columns: ['id', 'day', 'status', 'amount'],
  rows: c.rows.map(o => [String(o.id), o.day, o.status, String(o.amount)])
});
const biggest = fit.sizes[fit.sizes.length - 1];
const sumList = (c: Chunk) => partialSums(c).map(s => `${s.day}: ${s.sum}`).join(', ');

export const problem: KbSection[] = [
  {
    id: 'jedna-maszyna',
    title: 'Gdy dane rosną, a maszyna nie',
    blocks: [
      p(`Masz skrypt w pandas, który liczy dzienny przychód z pliku zamówień. Działa od roku, a plik rośnie. Co się stanie, gdy danych będzie dziesięć, a potem sto razy więcej?`),
      python(`orders = pd.read_parquet(path)\npaid = orders[orders.status == "paid"]\ndaily = paid.groupby("day").amount.sum()`, 'Skrypt w pandas'),
      p(`W zwykłym użyciu pandas wczytuje cały zbiór do pamięci jednego procesu. Pierwsza linia skryptu ładuje więc wszystkie zamówienia naraz. Granicą jest pamięć jednej maszyny.`),
      p(`Weźmy maszynę z ${fit.ramGb} GB pamięci i trzy rozmiary zbioru, liczone już po wczytaniu.`),
      table(
        ['Zbiór', `W całości, pamięć ${fit.ramGb} GB`, `Kawałki po ${fit.chunkMb} MB`],
        fit.sizes.map(s => [`${s.gb} GB`, s.verdict, String(chunksOf(s.gb))]),
        'Ilustracja, nie pomiar. Rozmiary oznaczają dane po wczytaniu do pamięci.'
      ),
      p(`W pierwszym wierszu pandas jest najprostszym narzędziem i nie ma czego zmieniać. Drugi wygląda dobrze tylko na papierze: część operacji pandas tworzy po drodze kopie danych, więc potrzeba więcej pamięci, niż zajmuje sam zbiór. Trzeci zbiór jest ponad ${Math.floor(biggest.gb / fit.ramGb)} razy większy niż pamięć maszyny. Tu skrypt skończy się błędem braku pamięci.`),
      h3('Pomysł: liczyć po kawałku'),
      p(`Prawa kolumna tabeli podpowiada wyjście. Zamiast wczytywać całość, można liczyć dane kawałek po kawałku. W pamięci musi się wtedy zmieścić jeden kawałek, a nie cały zbiór.`),
      p(`Zobaczmy to na danych, które da się ogarnąć wzrokiem. Sklep ma ${allOrders.length} zamówień z trzech dni. Dzielimy je na ${chunks.length} kawałki po ${chunks[0].rows.length} wiersze.`),
      tables(`Zamówienia sklepu w trzech kawałkach. Kolumna day to dzień zamówienia (miesiąc i dzień). Dane wymyślone.`, ...chunks.map(chunkTable)),
      p(`Pierwszy krok skryptu to filtr: zostaw zamówienia opłacone. Ten krok da się zrobić na każdym kawałku osobno. Żeby zdecydować o zamówieniu 2, nie trzeba znać żadnego innego wiersza. Z ${allOrders.length} zamówień zostaje ${paidCount}.`),
      p(`Drugi krok to suma na dzień. Tu pojawia się kłopot: zamówienia z dnia 11-01 leżą w kawałkach A i B, a z dnia 11-02 we wszystkich trzech. Żaden kawałek nie zna pełnej odpowiedzi. Każdy może policzyć tylko swoją część.`),
      table(
        ['Dzień', ...chunks.map(c => `Kawałek ${c.name}`), 'Razem'],
        dailyRevenue.map(d => [d.day, ...d.parts.map(v => (v ? String(v) : '–')), `<b>${d.total}</b>`]),
        'Ilustracja. Przychód z opłaconych zamówień: sumy częściowe każdego kawałka i wynik po ich złożeniu.'
      ),
      p(`Kawałek A daje dwie sumy częściowe (${sumList(chunks[0])}), kawałek B trzy, kawałek C dwie. Razem ${partialCount} sum częściowych. Dopiero po zestawieniu ich według dnia wychodzi wynik: ${dailyRevenue.map(d => `${d.total} dla ${d.day}`).join(', ')}.`),
      p(`To jest sedno całego rozdziału. Część pracy da się zrobić na każdym kawałku niezależnie. Część wymaga, żeby wyniki z różnych kawałków się spotkały. Ktoś musi to drugie zorganizować.`),
      h3('Samo pocięcie nie wystarcza'),
      list(
        `Ktoś musi zestawić wyniki z różnych kawałków, jak przy sumie na dzień.`,
        `Kawałki liczone po kolei na jednej maszynie nadal czekają w kolejce. Żeby było szybciej, trzeba je rozdać wielu maszynom.`,
        `Kawałek też może okazać się za duży dla pamięci.`
      ),
      deeper(
        'Zanim zmienisz narzędzie',
        `pandas też potrafi czytać dane porcjami. Działa to dobrze, gdy porcje nie muszą prawie niczego ze sobą uzgadniać. Operacje takie jak <code>groupby</code> są wtedy dużo trudniejsze i dokumentacja pandas odsyła do innych bibliotek.`,
        `Ta sama dokumentacja podpowiada prostsze kroki: wczytać mniej danych, na przykład tylko potrzebne kolumny, i użyć oszczędniejszych typów. To odsuwa granicę, ale jej nie znosi.`,
        `Rozmiar pliku mówi przy tym niewiele. Plik na dysku, zwłaszcza skompresowany, bywa dużo mniejszy niż te same dane w pamięci.`
      ),
      deeper(
        `Skąd ${fit.chunkMb} MB`,
        `To w Apache Spark wartość domyślna ustawienia <code>spark.sql.files.maxPartitionBytes</code>: tyle bajtów Spark najwyżej pakuje do jednego kawałka, gdy czyta pliki. Dotyczy tylko planowania odczytu. To nie jest ogólny limit rozmiaru kawałka ani zużycia pamięci.`
      )
    ]
  },
  {
    id: 'silnik-rozproszony',
    title: 'Więcej maszyn i silnik, który nimi kieruje',
    blocks: [
      p(`Pierwszy odruch to większa maszyna. To działa, dopóki taka maszyna istnieje i dopóki wystarcza, że całość liczy jeden komputer.`),
      p(`Druga droga to wiele zwykłych maszyn, z których każda liczy swoje kawałki w tym samym czasie. To <b>przetwarzanie rozproszone</b> (distributed processing). Brzmi prosto, ale ktoś musi wykonać cztery rzeczy, których w skrypcie pandas nie było.`),
      list(
        `<b>Pociąć</b> dane na kawałki.`,
        `<b>Rozdać</b> kawałki maszynom i powiedzieć każdej, co ma policzyć.`,
        `<b>Złożyć</b> wyniki, także wtedy, gdy wiersze z różnych kawałków muszą się spotkać, jak przy sumie na dzień.`,
        `<b>Powtórzyć</b> to, co przepadło, gdy jedna z maszyn padnie w połowie.`
      ),
      h3('Intuicja: biuro, które liczy papierowe zamówienia'),
      p(`Wyobraź sobie biuro, do którego trafiają papierowe zamówienia w teczkach. Jedna osoba nie przeliczy ich przez noc. Biuro ma więc kierownika i kilku pracowników.`),
      p(`Kierownik sam niczego nie liczy i nie nosi teczek. Czyta zlecenie („przychód z opłaconych zamówień na dzień”), układa plan i mówi każdemu, którą teczkę ma wziąć z archiwum. Pracownicy liczą: każdy bierze swoją teczkę, robi swoje i oddaje wynik. Gdy komuś praca przepadnie, kierownik każe policzyć tę teczkę komuś innemu.`),
      table(
        ['Praca', 'W biurze', 'W silniku rozproszonym'],
        [
          ['Pociąć', 'Zamówienia leżą w teczkach, a nie na jednym stosie', 'Dane są dzielone na kawałki'],
          ['Rozdać', 'Kierownik mówi każdemu, którą teczkę wziąć i co policzyć', 'Każda maszyna dostaje polecenie i sama czyta swój kawałek'],
          ['Złożyć', 'Kartki z wynikami trzeba zestawić w jedną odpowiedź', 'Wyniki z kawałków są łączone, także gdy wiersze muszą się spotkać'],
          ['Powtórzyć', 'Niedokończoną teczkę liczy ktoś inny', 'Praca utraconej maszyny jest liczona ponownie']
        ],
        'Cztery prace, które w skrypcie na jednej maszynie nie istniały. Analogia, nie opis konkretnego silnika.'
      ),
      p(`Ta analogia zostanie z nami do końca rozdziału. Przy każdym nowym pojęciu Sparka najpierw zobaczysz, czemu odpowiada w biurze.`),
      h3('Apache Spark: silnik, który robi to za Ciebie'),
      p(`Pisanie tych czterech rzeczy ręcznie przy każdym zapytaniu nie wchodzi w grę. Wykonuje je silnik. <b>Apache Spark</b> jest takim silnikiem, dostępnym jako open source. Bierze zapytanie zapisane w SQL albo w Pythonie, dzieli pracę na kawałki, rozdaje je maszynom i składa wynik.`),
      p(`Dwie rzeczy warto wiedzieć od początku. Spark sam nie przechowuje danych: czyta je ze źródła, najczęściej z plików w Twoim storage (Parquet, JSON, CSV i inne), i tam zapisuje wyniki. I nie kończy się na SQL. Ten sam silnik obsługuje streaming, czyli dane napływające na bieżąco, i machine learning.`),
      known(
        'W Snowflake',
        `Snowflake też jest rozproszony, tylko tego nie widać. Wysyłasz SQL, a virtual warehouse, czyli niezależny klaster obliczeniowy, liczy go równolegle. Wybierasz głównie rozmiar. W Sparku tę samą rolę pełni klaster, czyli grupa maszyn pracujących razem, ale jego części mają nazwy i da się je zobaczyć.`,
        `Analogia kończy się na danych. Snowflake sam zarządza tym, jak dane są zapisane i podzielone, a Ty widzisz tabele. Spark to silnik obliczeń, a nie magazyn. Za format plików i częściowo za ich podział na kawałki odpowiadasz Ty.`
      ),
      p(`Kolejne części rozbierają biuro na elementy: kto jest kim (część ${part('driver-executory')}), ile pracy idzie naraz (część ${part('rownoleglosc')}), jak wyniki z różnych kawałków się spotykają (część ${part('etapy-shuffle')}) i co się dzieje, gdy praca przepadnie (część ${part('awarie')}).`),
      deeper(
        'Skąd się wziął Spark',
        `Powstał w 2009 roku jako projekt badawczy w AMPLab na UC Berkeley. Na początku 2010 roku został otwarty, a od 2013 należy do Apache Software Foundation.`,
        `Wcześniejszym standardem był MapReduce. Autorzy Sparka chcieli modelu, który obsłuży dużo więcej rodzajów zadań i tak samo poradzi sobie z awarią maszyny. Chodziło zwłaszcza o zadania, które przechodzą przez te same dane wiele razy: algorytmy iteracyjne, czyli powtarzające ten sam krok, i interaktywną analizę.`
      )
    ]
  }
];
