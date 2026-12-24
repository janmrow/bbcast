import type { SourceFailure } from '../data/request';

export function describeAirQualityFailure(failure: SourceFailure): string {
  switch (failure.kind) {
    case 'network':
      return 'Nie udało się połączyć z Open-Meteo w sprawie jakości powietrza. Sprawdź połączenie z internetem i spróbuj ponownie.';
    case 'timeout':
      return 'Pobieranie jakości powietrza trwało zbyt długo. Spróbuj ponownie.';
    case 'invalid-data':
      return 'Nie udało się potwierdzić poprawności danych o jakości powietrza z Open-Meteo.';
    case 'http':
      if (failure.status === 429) {
        return 'Open-Meteo ogranicza liczbę zapytań o jakość powietrza. Spróbuj ponownie później.';
      }
      return `Serwer Open-Meteo zwrócił błąd HTTP ${failure.status} przy jakości powietrza. Spróbuj ponownie później.`;
  }
}
