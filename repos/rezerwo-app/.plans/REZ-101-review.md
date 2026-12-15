# REZ-101: przegląd planu względem kodu i biblioteki

Zakres: `.plans/REZ-101.md` i `.plans/REZ-101-changes.md`, porównane z kodem w `api/` i z biblioteką `api/lib/Rezerwo.Finance.Weeks.dll`. Oryginalne pliki nie zostały zmienione. Poprawiona wersja planu jest w `.plans/rez-101-without-lsp.md`.

## Status LSP

LSP C# działa (`csharp-ls` w `~/.dotnet/tools`). Użyte operacje:

- `hover` na `FinanceWeek.LocalDay` (`RoomsController.cs:61`) i na `FinanceWeek.FollowingMidnightUtc` (`RoomsController.cs:62`). Serwer zwrócił sygnatury z biblioteki.
- `findReferences` na `Room` (`RoomModels.cs:3`): 3 wystąpienia, wszystkie w `RoomsController.List` (`:14`, `:35`) i w deklaracji.
- `findReferences` na `RoomRow` (`RoomsController.cs:78`): 2 wystąpienia, w `List` (`:20`) i w deklaracji.
- `hover` na `RoomRow` (`RoomsController.cs:20`).
- `goToDefinition` na symbolach z biblioteki nie działa, bo jej kodu źródłowego nie ma w projekcie. Sygnatury `Bounds` nie da się sprawdzić przez LSP, bo w repozytorium nie ma jej użycia. Źródłem jest dekompilacja przez `ilspycmd`.

Ograniczenie: `dotnet restore` nie działa (`NU1301`, źródło `nuget.prod.gppra.tech` jest nieosiągalne z tego środowiska). Pakiety `Dapper` i `Microsoft.Extensions.TimeProvider.Testing` nie są przywrócone. Diagnostyka LSP pokazuje `CS0246` dla `Dapper`. Dlatego nie mogę sprawdzić przez LSP API `FakeTimeProvider` ani kodu zależnego od tych pakietów.

Źródło reguły tygodnia: OpenWiki `workshop`, `openwiki/week-policy.md`, sekcja `finance-week`. Odczytane w tej sesji i zgodne z planem.

## Źródło granic tygodnia

- Reguła biznesowa: tydzień zaczyna się w poniedziałek o 06:00 czasu lokalnego biura i kończy przed 06:00 następnego poniedziałku. Każde biuro ma własną strefę. Rezerwacje liczy się według godziny rozpoczęcia.
- Implementacja: w kodzie aplikacji nie ma logiki tygodnia finansowego poza wywołaniami `FinanceWeek` w `RoomsController.Availability`. Ta metoda wyznacza dzień i północ kolejnego dnia, a nie tydzień.
- Biblioteka `Rezerwo.Finance.Weeks` (`FinanceWeek`) udostępnia:
  - `DateOnly LocalDay(DateTimeOffset instant, TimeZoneInfo zone)`: lokalna data w strefie. Potwierdzone przez LSP.
  - `DateTimeOffset FollowingMidnightUtc(DateOnly day, TimeZoneInfo zone)`: północ następnego dnia w UTC. Potwierdzone przez LSP.
  - `(DateTime start, DateTime endExclusive) Bounds(DateOnly date, TimeZoneInfo zone)`: poniedziałek 06:00 tygodnia zawierającego `date` i poniedziałek 06:00 tygodnia następnego. Wartości są czasem ściennym bez strefy. Parametr `zone` służy tylko do sprawdzenia `null`. Potwierdzone tylko przez dekompilację.
- Istnieje też `OccupancyWindow.ForOffice` (`api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs`), który liczy tydzień od północy poniedziałku. Nie odpowiada regule REZ-101.

## Poprawki do planu

1. **`FinanceWeek.LocalDay`**: plan mówi, że zwraca chwilę `DateTime` w UTC. Zwraca `DateOnly`. Uzasadnienie: sygnatura z LSP `hover` i użycie w `RoomsController.cs:61`.
2. **`FinanceWeek.Bounds`**: plan mówi, że granice można użyć bez przeliczania strefy. To błąd. Zwracany `DateTime` jest czasem ściennym biura, więc trzeba go przeliczyć przez `TimeZoneInfo.ConvertTimeToUtc(..., zone)`. Uzasadnienie: ciało metody z dekompilacji, które nie używa `zone` poza sprawdzeniem `null`. Ten punkt nie został sprawdzony przez LSP.
3. **Wyznaczenie tygodnia dla chwil przed 06:00**: plan używa `LocalDay(now, zone)`. Dla poniedziałku 03:00 `Bounds` zwróciłby bieżący poniedziałek 06:00, czyli późniejszy niż `now`. Trzeba odjąć 6 godzin od czasu lokalnego przed wyznaczeniem daty. Uzasadnienie: reguła 06:00 z wiki i brak tej logiki w `FinanceWeek`.
4. **Strefa biura w `RoomRow`**: plan zakłada, że strefa jest dostępna przez projekcję `RoomRow`. `RoomRow` nie ma `time_zone` (potwierdzone przez `hover`), a zapytanie w `List` nie łączy się z `offices`. Trzeba dodać pole i `JOIN offices o ON o.id=r.office_id`, jak w `RoomsController.Availability` i `BookingService`. Uzasadnienie: `RoomsController.cs:20-22` i `:78-86`.
5. **`TimeProvider` w kontrolerze**: `RoomsController(Db db)` nie ma `TimeProvider`. Trzeba dodać parametr. `Program.cs:10` rejestruje `TimeProvider.System`, a `ApiFactory.cs:26-27` podmienia go na `FakeTimeProvider`.
6. **Filtry**: w `List` `officeId` działa jako dokładne porównanie `office_id=@officeId`. Bez rozróżniania wielkości liter działa tylko `equipment` (`StringComparer.OrdinalIgnoreCase`, `RoomsController.cs:33`). Plan w jednym zdaniu łączy oba filtry, więc należy go rozdzielić.
7. **Zakres `Room`**: `findReferences` potwierdza, że `Room` używany jest tylko w `RoomsController.List`. Dodanie `weekly_booking_count` nie wpływa na inne trasy.
8. **Parametry dat**: `starts_at_utc` jest zapisywane jako `DateTime` (`BookingService.cs:48-61`, `SqliteExtensions.cs:165-180`). Parametry porównania muszą być `DateTime` z `.UtcDateTime`, a nie `DateTimeOffset`.
9. **Test zegara**: `ApiFactory.Clock` to `FakeTimeProvider` (`ApiFactory.cs:16-18`). Plan wymienia `Clock.AdjustTime`. W repozytorium takiej metody nie ma i nie jest używana. Nie mogę potwierdzić API pakietu `Microsoft.Extensions.TimeProvider.Testing` 9.10.0, bo pakiet nie jest przywrócony (patrz ograniczenie LSP). Przed użyciem trzeba sprawdzić jego metody w przywróconym pakiecie.

## Niepotwierdzone

- Identyfikatory i nazwy sal w Warszawie oraz ich biura: nie odczytałem ich z `SqliteExtensions.cs`. Sala `Tejo` w biurze 2 (`LIS`, `Europe/Lisbon`) występuje w `HttpSmokeTests.cs`.
- `FakeTimeProvider.AdjustTime` i cała zależność `Microsoft.Extensions.TimeProvider.Testing`: pakiet nie jest przywrócony, więc LSP go nie widzi.
- Sygnatura `Bounds`: znana z dekompilacji, nie z LSP, bo w repozytorium nie ma jej użycia.
- Zachowanie `AddHours(-6)` w dniach zmiany czasu (DST): nie przetestowane.
- Porównanie tekstowe `starts_at_utc` przy wartościach z ułamkami sekund: nie zweryfikowane. Dane seedowane są bez ułamków.

## Zgodność z AGENTS.md

Plan pozostaje szkicem do przeglądu i nie jest do implementacji przed W4. Nie czytałem `.env`, baz `*.db` ani katalogu `backup/`. Nie uruchamiałem `./setup.sh` ani `./check.sh`, bo `dotnet restore` nie działa bez dostępu do NuGet.
