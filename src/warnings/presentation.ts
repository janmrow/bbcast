import type { SourceFailure } from '../data/request';

export function describeWarningsFailure(failure: SourceFailure): string {
  switch (failure.kind) {
    case 'network':
      return 'Nie udało się połączyć z IMGW w sprawie ostrzeżeń. Sprawdź połączenie z internetem i spróbuj ponownie.';
    case 'timeout':
      return 'Pobieranie ostrzeżeń IMGW trwało zbyt długo. Spróbuj ponownie.';
    case 'invalid-data':
      return 'Nie udało się potwierdzić poprawności danych ostrzeżeń IMGW.';
    case 'http':
      if (failure.status === 429) {
        return 'IMGW ogranicza liczbę zapytań. Spróbuj ponownie później.';
      }
      return `Serwer IMGW zwrócił błąd HTTP ${failure.status} przy ostrzeżeniach. Spróbuj ponownie później.`;
  }
}
