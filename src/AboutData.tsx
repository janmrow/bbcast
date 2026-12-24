import {
  CREATIVE_COMMONS_ATTRIBUTION_URL,
  IMGW_API_DOCS_URL,
  IMGW_WARNINGS_URL,
  OPEN_METEO_AIR_QUALITY_DOCS_URL,
  OPEN_METEO_URL,
} from './links';

export function AboutData() {
  return (
    <footer className="footer">
      <details className="about">
        <summary>O danych</summary>
        <div className="about-body">
          <section>
            <h3>Skąd znamy pogodę?</h3>
            <p>
              Dane pochodzą z Open-Meteo. Model szacuje pogodę dla centrum Bielska-Białej;
              bieżąca temperatura też jest oszacowaniem; w Twojej dzielnicy może być
              inaczej. BBcast nie służy do oceny bezpieczeństwa w górach. Opis na jutro to
              możliwa pogoda w ciągu dnia (najbardziej znaczący warunek), a nie pogoda
              całodobowa ani dokładny czas zjawiska.
            </p>
          </section>
          <section>
            <h3>Skąd znamy jakość powietrza?</h3>
            <p>
              To model CAMS ENSEMBLE (Copernicus) przez Open-Meteo, nie pomiar ze
              stacji: europejski indeks EAQI (nie polski indeks GIOŚ) oraz PM2.5 i PM10
              dla okolicy (11 km). Link do stacji GIOŚ przy ul. Partyzantów znajduje się
              w sekcji jakości powietrza, pod „Źródła i pomiary GIOŚ”.
            </p>
          </section>
          <section>
            <h3>Ostrzeżenia IMGW</h3>
            <p>
              Dane IMGW-PIB filtrowane po TERYT 2461 (miasto Bielsko-Biała) i
              przetworzone. Źródłem danych jest Instytut Meteorologii i Gospodarki
              Wodnej – Państwowy Instytut Badawczy. Ostrzeżenia obejmują obszar
              administracyjny i góry; sprawdź ograniczenia IMGW. Skrót karty powstaje
              tylko dla rozpoznanych szablonów z oficjalnej treści i wartości; zakresy
              mogą być skrócone. Przy skrócie pełna treść, terminy i prawdopodobieństwo
              są zawsze dostępne w szczegółach; pozostałe ostrzeżenia pokazujemy w
              całości, z terminami i prawdopodobieństwem w szczegółach.
            </p>
          </section>
          <section>
            <h3>Jak czytać godziny?</h3>
            <p>
              Wiersz 20–21 podaje przedział, pogodę i szansę opadów; pogoda opadowa,
              szansa, suma opadów i porywy dotyczą całej godziny, także części, która już
              minęła. Temperatura, wiatr i odczuwalna oraz pogoda bez opadów (mgła,
              zachmurzenie, słońce) dotyczą godziny na końcu przedziału, czyli 21:00.
              Krótka prognoza opisuje najbliższe zmiany, a przedziały nie wyznaczają
              dokładnego początku ani końca zjawiska.
            </p>
          </section>
          <section>
            <h3>Jak świeże są dane?</h3>
            <p>
              Godziny podajemy według czasu w Polsce. Dane pogodowe starsze niż 30
              minut oraz jakość powietrza i niepotwierdzone ostrzeżenia starsze niż 2
              godziny oznaczamy jako nieaktualne. Przycisk „Odśwież dane” sprawdza
              pogodę, jakość powietrza i ostrzeżenia IMGW.
            </p>
          </section>
          <section>
            <h3>Prywatność</h3>
            <p>
              Przeglądarka pobiera pogodę i jakość powietrza z Open-Meteo oraz ostrzeżenia
              z IMGW-PIB; serwisy otrzymują m.in. Twój adres IP i informacje o
              przeglądarce jako niezależni administratorzy tych danych. BBcast
              zapamiętuje tylko wybrany motyw; bez reklam, kont, plików cookie i
              analityki.
            </p>
          </section>
        </div>
      </details>
      <p className="attribution">
        Dane:{' '}
        <a href={OPEN_METEO_URL} rel="noopener">
          Open-Meteo
        </a>{' '}
        ·{' '}
        <a href={OPEN_METEO_AIR_QUALITY_DOCS_URL} rel="noopener">
          CAMS ENSEMBLE / Copernicus
        </a>{' '}
        ·{' '}
        <a href={CREATIVE_COMMONS_ATTRIBUTION_URL} rel="noopener">
          CC BY 4.0
        </a>{' '}
        ·{' '}
        <a href={IMGW_API_DOCS_URL} rel="noopener">
          IMGW-PIB
        </a>{' '}
        (dane przetworzone) ·{' '}
        <a href={IMGW_WARNINGS_URL} rel="noopener">
          Oficjalne ostrzeżenia IMGW
        </a>
      </p>
    </footer>
  );
}
