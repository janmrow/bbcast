export function AboutData() {
  return (
    <footer className="footer">
      <details className="about">
        <summary>O danych</summary>
        <div className="about-body">
          <section>
            <h3>Skąd znamy pogodę?</h3>
            <p>
              Dane pochodzą z Open-Meteo. Model pogodowy wykorzystuje pomiary, by
              oszacować obecną i przyszłą pogodę w centrum Bielska-Białej. Nawet bieżąca
              temperatura jest takim oszacowaniem. W Twojej dzielnicy warunki mogą być
              inne. BBcast nie służy do oceny bezpieczeństwa w górach.
            </p>
          </section>
          <section>
            <h3>Jak czytać godziny?</h3>
            <p>Opady w górnym panelu dotyczą minionego okresu. Mogło już przestać padać.</p>
            <p>
              W wierszu 20–21 szansa opadów, ich suma i porywy dotyczą całej godziny,
              nawet jeśli część już minęła. Temperatura i wiatr dotyczą godziny 21:00.
              Rozwiń wiersz, żeby zobaczyć szczegóły.
            </p>
          </section>
          <section>
            <h3>Jak świeże są dane?</h3>
            <p>
              „Stan na” wskazuje godzinę, której dotyczą dane. Gdy dane mają ponad 30
              minut, zobaczysz ostrzeżenie. Wszystkie godziny podajemy według czasu w
              Polsce.
            </p>
          </section>
          <section>
            <h3>Prywatność</h3>
            <p>
              Przeglądarka pobiera pogodę bezpośrednio z Open-Meteo. Serwis otrzymuje
              m.in. Twój adres IP i informacje o przeglądarce; jest niezależnym
              administratorem tych danych. BBcast zapamiętuje tylko wybrany motyw — i
              dopiero po Twoim wyborze. Nie używamy reklam, kont, plików cookie ani
              narzędzi analitycznych.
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
