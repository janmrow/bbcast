export function AboutData() {
  return (
    <footer className="footer">
      <details className="about">
        <summary>O danych</summary>
        <div className="about-body">
          <section>
            <h3>Skąd pochodzą dane?</h3>
            <p>
              Pogodę dla centrum Bielska-Białej (49,82° N, 19,04° E) pobieramy z Open-Meteo.
              Są to dane z modeli meteorologicznych, a nie pomiar z lokalnej stacji.
              Open-Meteo może użyć najbliższego punktu siatki modelu, więc warunki w
              dzielnicach i w górach mogą się różnić. BBcast nie służy do oceny
              bezpieczeństwa w górach.
            </p>
          </section>
          <section>
            <h3>Jak czytać aktualną pogodę?</h3>
            <p>
              Temperatura, temperatura odczuwalna i prędkość wiatru dotyczą podanej chwili.
              Opady to suma z okresu przed odczytem; deszcz lub śnieg mogły już ustać.
              Zakres czasu jest pokazany przy sumie opadów. Gdy opis pogody dotyczy opadów,
              ten sam miniony okres odnosi się także do opisu i sumy, pokazanych razem.
              Przy chmurach i mgle opis dotyczy chwili odczytu. Pełna data i czas odczytu są
              dostępne przy znaczniku czasu, a przy starszych lub niejednoznacznych odczytach
              data jest widoczna od razu. Jeśli długość okresu opadów jest nieznana,
              pokazujemy „Długość okresu nieznana”.
            </p>
          </section>
          <section>
            <h3>Jak czytać najbliższe godziny?</h3>
            <p>
              Każdy wiersz pokazuje po lewej stronie przedział i szansę opadów, a po prawej
              temperaturę o wskazanej godzinie. Dotknij wiersza lub wybierz go klawiaturą,
              aby zobaczyć pełne szczegóły. W rozwinięciu godzina po lewej dotyczy całego
              przedziału: szansa opadów, suma opadów, porywy i opis opadów. Godzina po prawej
              dotyczy chwili: temperatura, odczuwalna, wiatr i opis chmur lub mgły.
              Pierwsza widoczna godzina może obejmować przedział, który już się zaczął;
              wtedy podane wartości nadal dotyczą całej godziny („W trakcie · pełna godzina”).
              Porywy to maksimum z przedziału, a suma opadów to prognozowana ilość w
              milimetrach. Szansa opadów określa prawdopodobieństwo, że w przedziale spadnie
              ponad 0,1 mm; nie jest intensywnością ani gwarancją. Krótkie podsumowanie
              najbliższych godzin powstaje z tych samych danych i wskazuje wybrane zmiany
              pogody. Brak początku prognozy oznaczamy przed podsumowaniem, a brakujące wpisy
              wewnątrz listy — osobno. W zwiniętym wierszu opis opadów w drugiej linii podaje
              pełny przedział, a opis mgły godzinę wskazanej chwili. Poszczególne godziny
              znikają z listy, gdy ich czas minie.
            </p>
          </section>
          <section>
            <h3>Kiedy dane są aktualne?</h3>
            <p>
              Czas „Stan na” to czas odczytu ze źródła, a nie moment pobrania. Odczyt starszy
              niż 30 minut oznaczamy jako dane sprzed ponad 30 min; ostrzeżenie pozostaje
              widoczne także podczas odświeżania. Dane możesz odświeżyć ręcznie. Jeśli
              pobieranie się nie powiedzie, nadal zobaczysz ostatnie poprawnie pobrane dane.
              Po udanym odświeżeniu krótko potwierdzamy sprawdzenie danych, a gdy źródło poda
              nowszy czas odczytu, informujemy o nowszym odczycie. Wszystkie godziny podajemy
              według czasu obowiązującego w Polsce.
            </p>
          </section>
          <section>
            <h3>Prywatność i ustawienia</h3>
            <p>
              BBcast nie ma kont, reklam, plików cookie ani narzędzi analitycznych. Jedynym
              żądaniem zewnętrznym jest zapytanie do Open-Meteo wysyłane bezpośrednio z
              przeglądarki, bez poświadczeń. Open-Meteo otrzymuje zwykłe dane połączenia,
              w tym Twój adres IP, informacje o przeglądarce i współrzędne zapytania, i
              działa jako niezależny administrator danych. Odczytów pogodowych nie zapisujemy
              trwale. Jedyną rzeczą zapisywaną w przeglądarce jest wybrany motyw jasny lub
              ciemny pod kluczem bbcast:appearance; gdy motyw nie został wybrany, aplikacja
              kieruje się ustawieniem systemowym, którego nie zapisuje.
            </p>
          </section>
        </div>
      </details>
      <p className="attribution">
        Dane:{' '}
        <a href="https://open-meteo.com/" rel="noopener">
          Open-Meteo
        </a>{' '}
        ·{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">
          CC BY 4.0
        </a>
      </p>
    </footer>
  );
}
