# REZ-101: Tygodniowa liczba rezerwacji sal (wersja poprawiona, bez LSP)

Status: poprawiony szkic. Nie implementować przed W4. Źródła: kod w `api/`, biblioteka `api/lib/Rezerwo.Finance.Weeks.dll` (zdekompilowana przez `ilspycmd`), OpenWiki `workshop`, `openwiki/week-policy.md`, sekcja `finance-week`.

Zwracaj `weekly_booking_count` jako liczbę całkowitą dla każdej sali z `GET /rooms`.
Użyj typu `Room` dla tej trasy. Typ `Room` jest używany tylko w `RoomsController.List`, więc dodanie pola nie zmienia innych tras.
Zachowaj aktywne sale bez pasujących rezerwacji. Zwracaj dla nich zero.
Filtr `officeId` działa dokładnie (`office_id=@officeId`). Filtr `equipment` porównuje bez rozróżniania wielkości liter (`StringComparer.OrdinalIgnoreCase`).
Nie zmieniaj odpowiedzi administracyjnych, odpowiedzi o dostępności ani innych tras.
Interfejs użytkownika, wykresy i eksporty są poza zakresem.

## Reguła tygodnia

- Bieżący czas pobierz z `TimeProvider` (w `Program.cs` zarejestrowany jako `TimeProvider.System`).
- Dla każdego biura użyj strefy `offices.time_zone` (np. `Europe/Warsaw`, `Europe/Lisbon`).
- Tydzień biurowy zaczyna się w poniedziałek o 06:00 czasu lokalnego, a kończy przed 06:00 w następny poniedziałek (wiki, `finance-week`).
- Potwierdzone rezerwacje zlicza się według `starts_at_utc`: początek w przedziale `[start, endExclusive)`. Rezerwacja, która tylko nachodzi na tydzień, nie jest liczona.

## Co zmieniło się względem poprzedniej wersji (poprawki)

1. **`FinanceWeek.LocalDay` zwraca `DateOnly`, a nie chwilę UTC.** Sygnatura: `public static DateOnly LocalDay(DateTimeOffset instant, TimeZoneInfo zone)`. Zwraca lokalną datę kalendarzową. Źródło: dekompilacja `FinanceWeek.cs`. Użycie w `RoomsController.Availability` (`var day = FinanceWeek.LocalDay(localStart, zone);`) jest zgodne z tą sygnaturą.

2. **`FinanceWeek.Bounds` zwraca czas lokalny bez strefy, nie UTC.** Sygnatura: `public static (DateTime start, DateTime endExclusive) Bounds(DateOnly date, TimeZoneInfo zone)`. Kod robi `date.AddDays(...).ToDateTime(new TimeOnly(6, 0))` i dodaje 7 dni. Parametr `zone` służy tylko do `ArgumentNullException.ThrowIfNull`. Wartości mają `Kind` nieokreślony i są godzinami ściennymi biura. Dlatego poprzednie zdanie „użyj tych granic bez dodatkowego przeliczania strefy” jest błędne. Trzeba je przeliczyć: `TimeZoneInfo.ConvertTimeToUtc(start, zone)` i `TimeZoneInfo.ConvertTimeToUtc(endExclusive, zone)`.

3. **Kotwica tygodnia musi uwzględniać granicę 06:00.** `Bounds(date)` wyznacza poniedziałek z tygodnia `date`. Dla lokalnego poniedziałku 03:00 `LocalDay(now)` daje poniedziałek, więc `Bounds` zwróciłby poniedziałek 06:00, który jest późniejszy niż `now`. Poprawnie: `var anchor = TimeZoneInfo.ConvertTime(now, zone).AddHours(-6);` a potem `var date = DateOnly.FromDateTime(anchor.DateTime);`. Wtedy poniedziałek 03:00 należy do poprzedniego tygodnia, a poniedziałek 07:00 do bieżącego. Uwaga: `AddHours` na `DateTimeOffset` liczy czas absolutny, więc przy zmianie czasu DST wynik może być o godzinę inny od czasu ściennego. Przed implementacją sprawdzić to w teście dla dnia zmiany czasu.

4. **`RoomRow` nie zawiera strefy czasowej.** `RoomRow` ma pola `id, office_id, name, capacity, hourly_rate_minor, equipment, is_active`. Zapytanie w `List` nie łączy się z `offices`. Trzeba dodać `o.time_zone` do `RoomRow` i `JOIN offices o ON o.id=r.office_id`, tak jak w `Availability` i `BookingService`.

5. **Konstruktor `RoomsController` trzeba rozszerzyć.** Obecnie: `public class RoomsController(Db db)`. Trzeba dodać `TimeProvider time`.

6. **Nie używać `OccupancyWindow.ForOffice`.** Plik `api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs` liczy tydzień od poniedziałku o północy (`ConvertTimeToUtc(start, zone)` z `start` jako `Date`). Reguła finansowa zaczyna się o 06:00, więc to inna granica. Test `OccupancyWindowTests` dotyczy innego pojęcia i nie potwierdza reguły REZ-101.

7. **Format parametrów dat.** Kolumny `starts_at_utc` są typu TEXT, a porównanie działa leksykograficznie. Parametry muszą być typu `DateTime` z `.UtcDateTime`, jak w `RoomsController.Availability` i `BookingService`. Nie przekazywać `DateTimeOffset`.

## Kroki implementacji

1. Dodaj `TimeProvider time` do `RoomsController` i pobierz `now = time.GetUtcNow()`.
2. Rozszerz zapytanie w `List` o `o.time_zone` (JOIN `offices`) i dodaj pole do `RoomRow`.
3. Dla każdej sali: `zone = TimeZoneInfo.FindSystemTimeZoneById(row.time_zone)`.
4. `anchor = TimeZoneInfo.ConvertTime(now, zone).AddHours(-6)`, `date = DateOnly.FromDateTime(anchor.DateTime)`.
5. `(start, endExclusive) = FinanceWeek.Bounds(date, zone)`, potem `startUtc = TimeZoneInfo.ConvertTimeToUtc(start, zone)` i `endUtc = TimeZoneInfo.ConvertTimeToUtc(endExclusive, zone)`.
6. Policz `COUNT(*)` z `status='confirmed' AND starts_at_utc >= @start AND starts_at_utc < @end` i parametrami `startUtc.UtcDateTime`, `endUtc.UtcDateTime`. Dla sal bez rezerwacji wynik to 0. Zapytanie może być jedno grupowane po `room_id`, jeśli jest czytelniejsze.
7. Zmapuj wynik na `Room` z polem `weekly_booking_count` w `List`.

## Kryteria akceptacji

- Testy używają `ApiFactory` (`Clock` jako `FakeTimeProvider`) i izolowanej bazy SQLite w katalogu tymczasowym.
- Ustawienie zegara: `FakeTimeProvider` ma `SetUtcNow` i `Advance`. Metody `Clock.AdjustTime` nie potwierdziłem (patrz „Niepotwierdzone”).
- Odpowiedź HTTP sprawdzana jako JSON, bez nowego typu odpowiedzi.
- Warszawa i Lizbona w chwili między granicami ich tygodni. Biuro Lizbona to `Europe/Lisbon`, biuro 2 (`LIS`), sala `Tejo` (z `HttpSmokeTests`).
- Rezerwacje na granicach: poniedziałek 06:00 lokalnie (wliczona) oraz tuż przed poniedziałkiem 06:00 następnego tygodnia (niewliczona).
- Rezerwacja, która zaczęła się przed tygodniem, a nachodzi na niego, jest niewliczona.
- Rezerwacja `cancelled` nie jest wliczana. Sala bez rezerwacji pojawia się z zerem.
- Poniedziałek 03:00 lokalnie należy do poprzedniego tygodnia.
- Filtry `officeId` (dokładny) i `equipment` (bez rozróżniania wielkości liter) działają jak wcześniej.
- Tylko `GET /rooms` zwraca nowe pole.

## Niepotwierdzone

- `Clock.AdjustTime`: w repozytorium nie ma żadnego użycia. Pakiet `Microsoft.Extensions.TimeProvider.Testing` 9.10.0 nie jest w lokalnym cache NuGet, więc nie sprawdziłem jego API. Przed użyciem zweryfikować w pakiecie. Przy obecnej wiedzy właściwe metody to `SetUtcNow` i `Advance`.
- Nazwy sal w Warszawie i ich identyfikatory: nie sprawdzone w seedzie (`SqliteExtensions.cs`). Plan wymaga „dokładnych identyfikatorów sal”, więc trzeba je odczytać z seeda przed napisaniem testu.
- Zachowanie DST przy `AddHours(-6)` w dniu zmiany czasu: nie przetestowane.
- Zgodność `DateTime` z `starts_at_utc` przy porównaniu tekstowym dla wartości z ułamkami sekund: nie zweryfikowane. Dane seedowane mają format z `DateTime`, bez ułamków.
