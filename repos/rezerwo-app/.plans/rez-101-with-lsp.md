# REZ-101: Tygodniowa liczba rezerwacji sal (wersja poprawiona, z LSP C#)

Status: poprawiony szkic. Nie implementować przed W4. Źródła: kod w `api/`, serwer `csharp-ls` (LSP), biblioteka `api/lib/Rezerwo.Finance.Weeks.dll` (sygnatury z dekompilacji `ilspycmd`), OpenWiki `workshop`, `openwiki/week-policy.md`, sekcja `finance-week`.

Oznaczenia: **[LSP]** potwierdzone przez `csharp-ls`. **[dekompilacja]** sygnatura z `ilspycmd`, nieprzetestowana przez LSP. **[niepotwierdzone]** wymaga sprawdzenia.

Zwracaj `weekly_booking_count` jako liczbę całkowitą dla każdej sali z `GET /rooms`.
Użyj typu `Room`. **[LSP]** `Room` jest używany tylko w `RoomsController.List` (`RoomModels.cs:3`, `RoomsController.cs:14`, `:35`), więc nowe pole nie zmienia innych tras.
Zachowaj aktywne sale bez pasujących rezerwacji. Zwracaj dla nich zero.
Filtr `officeId` działa dokładnie (`office_id=@officeId`). Filtr `equipment` porównuje bez rozróżniania wielkości liter (`StringComparer.OrdinalIgnoreCase`, `RoomsController.cs:33`).
Nie zmieniaj odpowiedzi administracyjnych, odpowiedzi o dostępności ani innych tras.
Interfejs użytkownika, wykresy i eksporty są poza zakresem.

## Reguła tygodnia

- Bieżący czas z `TimeProvider` (`Program.cs:10` rejestruje `TimeProvider.System`).
- Dla każdego biura strefa z `offices.time_zone` (np. `Europe/Warsaw`, `Europe/Lisbon`).
- Tydzień biurowy zaczyna się w poniedziałek o 06:00 czasu lokalnego, a kończy przed 06:00 następnego poniedziałku (wiki, `finance-week`).
- Liczy się potwierdzone rezerwacje (`status='confirmed'`) według `starts_at_utc` w przedziale `[start, endExclusive)`. Rezerwacja, która tylko nachodzi na tydzień, nie jest liczona.

## Biblioteka `FinanceWeek`

- **[LSP]** `DateOnly LocalDay(DateTimeOffset instant, TimeZoneInfo zone)`: lokalna data w strefie. Plan wcześniej błędnie mówił, że zwraca `DateTime` w UTC.
- **[LSP]** `DateTimeOffset FollowingMidnightUtc(DateOnly day, TimeZoneInfo zone)`: północ następnego dnia w UTC.
- **[dekompilacja]** `(DateTime start, DateTime endExclusive) Bounds(DateOnly date, TimeZoneInfo zone)`: poniedziałek 06:00 tygodnia zawierającego `date` i poniedziałek 06:00 tygodnia następnego. Wartości są czasem ściennym **bez strefy**. Parametr `zone` służy tylko do sprawdzenia `null`. Trzeba je przeliczyć przez `TimeZoneInfo.ConvertTimeToUtc`. Poprzedni plan twierdził, że nie trzeba.
- `OccupancyWindow.ForOffice` (`api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs`) liczy tydzień od północy poniedziałku. Nie używać go do REZ-101.

## Kroki implementacji

1. **[LSP]** `RoomRow` nie ma pola `time_zone` (`RoomsController.cs:78`), a jego jedyne użycie to `List` (`:20`). Dodać `o.time_zone` do `RoomRow` i `JOIN offices o ON o.id=r.office_id` w zapytaniu `List`, jak w `Availability` i `BookingService`.
2. Dodać parametr `TimeProvider time` do `RoomsController(Db db)`. Teraz konstruktor ma tylko `Db db`.
3. `now = time.GetUtcNow()`. Dla każdego biura: `zone = TimeZoneInfo.FindSystemTimeZoneById(row.time_zone)`.
4. Dla chwil przed 06:00 w poniedziałek trzeba cofnąć o 6 godzin: `anchor = TimeZoneInfo.ConvertTime(now, zone).AddHours(-6)`, `date = DateOnly.FromDateTime(anchor.DateTime)`. Bez tego poniedziałek 03:00 trafiłby do tygodnia, który jeszcze się nie zaczął.
5. `(start, endExclusive) = FinanceWeek.Bounds(date, zone)`. Przeliczyć: `startUtc = TimeZoneInfo.ConvertTimeToUtc(start, zone)`, `endUtc = TimeZoneInfo.ConvertTimeToUtc(endExclusive, zone)`.
6. Zapytanie: `COUNT(*)` z `status='confirmed' AND starts_at_utc >= @start AND starts_at_utc < @end`, z parametrami `startUtc.UtcDateTime` i `endUtc.UtcDateTime`. **[LSP]** `starts_at_utc` jest zapisywane jako `DateTime` (`BookingService.cs:48-61`, `SqliteExtensions.cs:165-180`), więc nie przekazywać `DateTimeOffset`. Sale bez rezerwacji dostają zero.
7. Mapowanie na `Room` z polem `weekly_booking_count` w `List`.

## Kryteria akceptacji

- Testy używają `ApiFactory` (`Clock` to `FakeTimeProvider`, `ApiFactory.cs:16-18`) i izolowanej bazy SQLite.
- Ustawianie zegara: **[niepotwierdzone]** `Clock.AdjustTime` nie występuje w repozytorium, a pakiet `Microsoft.Extensions.TimeProvider.Testing` 9.10.0 nie jest przywrócony, więc LSP go nie widzi. Metody do ustawiania czasu trzeba sprawdzić w pakiecie przed użyciem.
- Warszawa i Lizbona w chwili między granicami ich tygodni. Lizbona: biuro 2 (`LIS`, `Europe/Lisbon`), sala `Tejo` (`HttpSmokeTests.cs`).
- Rezerwacje na granicach: poniedziałek 06:00 lokalnie (wliczona) i tuż przed poniedziałkiem 06:00 następnego tygodnia (niewliczona).
- Rezerwacja zaczęta przed tygodniem, a nachodząca na niego, jest niewliczona.
- Rezerwacja `cancelled` nie jest wliczana. Sala bez rezerwacji pojawia się z zerem.
- Poniedziałek 03:00 lokalnie należy do poprzedniego tygodnia.
- Filtry `officeId` (dokładny) i `equipment` (bez rozróżniania wielkości liter) działają jak wcześniej.
- Tylko `GET /rooms` zwraca nowe pole.

## Niepotwierdzone

- Identyfikatory i nazwy sal w Warszawie: nie odczytane z `SqliteExtensions.cs`.
- Sygnatura `Bounds` i `FollowingMidnightUtc` w LSP: w repozytorium `Bounds` nie ma użycia, więc LSP go nie pokazał.
- Zachowanie `AddHours(-6)` w dniu zmiany czasu (DST): nie przetestowane.
- Porównanie tekstowe `starts_at_utc` przy ułamkach sekund: nie zweryfikowane. Dane seedowane nie mają ułamków.
- Przywracanie pakietów NuGet: `dotnet restore` kończy się błędem `NU1301` (źródło niedostępne), więc testy i `./check.sh api` nie były uruchamiane.
