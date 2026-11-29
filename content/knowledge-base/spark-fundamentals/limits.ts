import { deeper, figure, h3, known, list, p, python } from '../blocks';
import type { KbSection } from '../types';
import { part } from './example';

/** Części 6 i 8: co się dzieje, gdy maszyna padnie, i dlaczego wynik potrafi przeciążyć driver. */

export const limits: KbSection[] = [
  {
    id: 'awarie',
    title: 'Gdy maszyna padnie w połowie',
    blocks: [
      p(`Jedna maszyna psuje się rzadko. Sto maszyn pracujących przez całą noc to już inna statystyka: któraś zawiedzie w trakcie pracy. Silnik rozproszony musi to wytrzymać bez Twojego udziału.`),
      h3('Intuicja: teczki dostaje inny pokój'),
      p(`W jednym z pokojów w połowie pracy gaśnie światło. Teczki, które tam liczono, nie są skończone. Kierownik nie odwołuje całego zlecenia. Poleca innemu pokojowi wziąć te same teczki z archiwum i policzyć je od początku.`),
      p(`Działa to z dwóch powodów. Oryginały teczek nadal leżą w archiwum, nikt ich nie zabrał ani nie popisał. A kierownik ma zapisane, co z każdą teczką trzeba zrobić. Niedokończona praca z ciemnego pokoju po prostu przepada.`),
      h3('W Sparku: task jest ponawiany'),
      p(`Spark robi to samo na poziomie taska. Gdy pada maszyna, pada działający na niej executor, a jego taski zostają przerwane. Task, który się nie powiódł, jest uruchamiany ponownie. Partycję da się policzyć od nowa, bo dane źródłowe nadal leżą w storage, a Spark wie, z jakich kroków partycja powstaje.`),
      figure(`Ilustracja. Los tasków, gdy ich executor pada w trakcie pracy. Wyróżniony krok to awaria.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Taski 3 i 4 z zapytania o opłacone zamówienia',
            steps: [
              { name: 'Pierwsza próba', where: 'executor 2 pada w trakcie', hot: true },
              { name: 'Decyzja drivera', where: 'oba taski wracają do kolejki', hot: false },
              { name: 'Druga próba', where: 'executor 1 liczy partycje 3 i 4 od nowa', hot: false }
            ]
          }
        ]
      }),
      p(`Dlatego awaria jednego executora zwykle spowalnia zapytanie, zamiast je kończyć. Pozostałe taski idą dalej, a przepada tylko praca wykonana na utraconej maszynie.`),
      h3('Gdzie ta ochrona się kończy'),
      list(
        `<b>Ponawianie ma limit.</b> Gdy ten sam task zawodzi kilka razy z rzędu, Spark uznaje, że problem nie jest przypadkowy, i przerywa cały job. Zwykle oznacza to błąd w danych albo w kodzie, a nie pechową maszynę.`,
        `<b>Driver nie jest chroniony w ten sposób.</b> Ponawianiem tasków kieruje driver. Jeśli padnie on sam, nie ma kto rozesłać pracy od nowa.`,
        `<b>Na laptopie jest inaczej.</b> W trybie lokalnym, w którym będziesz się uczyć, taski domyślnie nie są ponawiane. Szczegóły są w ramce.`
      ),
      known(
        'W Snowflake',
        `W hurtowni awaria maszyny w środku zapytania to sprawa usługi. Nie widzisz jej i nie projektujesz pod nią zapytań.`,
        `Analogia kończy się na Twoim kodzie. W Sparku ponawiany task wykonuje Twój kod jeszcze raz. Jeśli task robi coś poza liczeniem, na przykład wysyła żądanie do zewnętrznej usługi, może to zrobić dwa razy. Stąd nacisk na operacje, które można bezpiecznie powtórzyć.`
      ),
      deeper(
        'Nazwy ustawień i inne ścieżki awarii',
        `Limit ponowień to w Apache Spark ustawienie <code>spark.task.maxFailures</code>, domyślnie 4. Oznacza liczbę kolejnych porażek tego samego taska, po której Spark rezygnuje z joba. Dozwolonych ponowień jest więc o jedno mniej.`,
        `Limit 4 to nie cała historia. To nie jest jedyna ścieżka awarii: gdy przepadną pliki zapisane w shuffle'u, Spark powtarza brakującą część wcześniejszego etapu, a etapy mają własny limit kolejnych prób (<code>spark.stage.maxConsecutiveAttempts</code>, domyślnie 4).`,
        `Tryb lokalny ma osobny zapis: <code>local[K,F]</code> oznacza K wątków roboczych i F dozwolonych porażek. W lokalnym teście (PySpark 4.0.1 i 4.3.0) task, który padł przy pierwszej próbie, przerwał job na <code>local[3]</code>, a na <code>local[3,4]</code> został ponowiony i job się zakończył. Wniosek o braku ponowień w zwykłym trybie lokalnym opiera się na tym jednym teście i na opisie z dokumentacji.`
      )
    ]
  },
  {
    id: 'pamiec-drivera',
    title: 'Wynik i pamięć drivera',
    blocks: [
      p(`W kodzie z poprzedniej części wynik szedł od executorów prosto do storage. W biurze: z pokojów prosto do archiwum. Kierownik tylko planował i wydawał polecenia. Zmienia się to, gdy powiesz: przynieście mi wszystko na biurko.`),
      p(`Biurko kierownika jest jedno i niewielkie. Kartka z trzema sumami zmieści się bez trudu. Wszystkie zamówienia z całego roku już nie.`),
      h3('W Sparku: collect() i toPandas()'),
      p(`Tak działają dwie metody DataFrame'u: <code>collect()</code> i <code>toPandas()</code>. Ściągają wszystkie wiersze wyniku z executorów do drivera. A driver to jeden proces z ograniczoną pamięcią. Wraca problem z części ${part('jedna-maszyna')}: całość w pamięci jednej maszyny. Przy zbyt dużym zbiorze kończy się to błędem braku pamięci.`),
      figure(`Ilustracja. Dokąd trafia wynik tego samego zapytania. Wyróżnione kroki obciążają pamięć drivera.`, {
        kind: 'lanes',
        lanes: [
          {
            label: 'Wynik zapisany do storage',
            steps: [
              { name: 'Liczenie partycji', where: 'executory', hot: false },
              { name: 'Zapis plików wyniku', where: 'executory i storage', hot: false },
              { name: 'Statusy tasków', where: 'driver', hot: false }
            ]
          },
          {
            label: 'Wynik ściągnięty przez collect()',
            steps: [
              { name: 'Liczenie partycji', where: 'executory', hot: false },
              { name: 'Wysłanie wszystkich wierszy', where: 'z executorów do drivera', hot: true },
              { name: 'Cały wynik w pamięci', where: 'driver, jeden proces', hot: true }
            ]
          }
        ]
      }),
      p(`Liczenie w obu wariantach jest takie samo i tak samo rozproszone. Różnica pojawia się na końcu: dokąd idzie wynik.`),
      python(`daily.write.parquet(daily_path)\norders.show(5)\ntotals = daily.collect()`, 'Trzy sposoby na wynik'),
      list(
        `<code>write</code> zapisuje wynik do storage. Wiersze nie przechodzą przez driver, więc rozmiar wyniku nie ma znaczenia dla jego pamięci.`,
        `<code>show(5)</code> wypisuje pięć wierszy do podglądu. Podobnie działa <code>take(5)</code>, które zwraca je do programu.`,
        `<code>collect()</code> na <code>daily</code> jest bezpieczne, bo po agregacji zostaje jeden wiersz na dzień. Ta sama metoda na <code>orders</code> ściągnęłaby wszystkie zamówienia.`
      ),
      p(`Praktyczna reguła: duży wynik zapisuj do tabeli albo plików. Do drivera ściągaj tylko to, co małe: kilka wierszy do podglądu albo wynik po agregacji.`),
      known(
        'W pandas i hurtowni',
        `Tę pułapkę znasz z pracy z hurtownią. Zapytanie liczy warehouse, ale gdy ściągasz jego wynik do pandas na laptopie, wynik musi się zmieścić u Ciebie. <code>toPandas()</code> to dokładnie ten ruch.`,
        `Analogia kończy się na skutkach. Laptop, któremu zabrakło pamięci, psuje tylko Twoją analizę. Driver, któremu zabrakło pamięci, kończy całą aplikację Sparka, razem z pracą, którą executory już wykonały.`
      ),
      deeper(
        'Bezpiecznik i pamięć drivera',
        `Apache Spark ma na to bezpiecznik: <code>spark.driver.maxResultSize</code>, domyślnie 1 GB. Gdy łączny rozmiar wyników ściąganych przez jedną operację go przekroczy, job jest przerywany. Samo podniesienie limitu nie pomaga, bo wtedy grozi brak pamięci. Pamięć drivera ustawia <code>spark.driver.memory</code>, w Apache Spark domyślnie 1 GB.`
      ),
      deeper(
        'Spark Connect: wynik trafia do klienta',
        `Opis wyżej dotyczy klasycznego trybu, w którym Twój program działa razem z driverem. W trybie Spark Connect z części ${part('spark-pyspark-databricks')} Twój program jest osobnym klientem, a wyniki są do niego przesyłane porcjami. Zebrany wynik zajmuje wtedy pamięć klienta. Granica się przesuwa, ale nie znika: całość nadal ląduje w jednym procesie.`
      ),
      deeper(
        'Kiedy jeszcze driver dotyka danych',
        `Driver czasem jednak dotyka danych. W Apache Spark przygotowuje małą tabelę, którą rozsyła executorom przy joinie. A w lokalnym teście (PySpark 4.0.1 i 4.3.0, <code>local[3]</code>) bardzo małe zapytanie na wartościach wpisanych wprost w SQL policzył sam, bez uruchamiania joba.`
      )
    ]
  }
];
