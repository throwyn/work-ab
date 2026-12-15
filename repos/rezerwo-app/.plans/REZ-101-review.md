# REZ-101: przegląd planu względem kodu i biblioteki

Zakres: `.plans/REZ-101.md` i `.plans/REZ-101-changes.md`, porównane z kodem w `api/` i z biblioteką `api/lib/Rezerwo.Finance.Weeks.dll`. Oryginalne pliki nie zostały zmienione. Poprawiona wersja planu jest w `.plans/rez-101-without-lsp.md`.

## Status LSP

Nie udało się użyć LSP C#. Narzędzie `LSP` zwraca błąd: `Executable not found in $PATH: "csharp-ls"`. Binarnego `csharp-ls`, `csharp-lsp` ani `OmniSharp` nie ma w PATH ani w `~/.dotnet/tools`. Katalog `~/.dotnet/tools` zawiera `dotnet-ef`, `ilspycmd` i pakiet `grupapracuj.dev.tool`, ale żaden z nich nie jest serwerem LSP. Przed kolejnym przeglądem trzeba ustalić, gdzie zainstalowano serwer, i dodać go do PATH albo podać pełną ścieżkę.

Ustalenia poniżej pochodzą z odczytu plików, `rg` oraz dekompilacji biblioteki przez `ilspycmd` (wynik w katalogu roboczym sesji). Nie są potwierdzone przez LSP.

## Źródło granic tygodnia

- Reguła biznesowa: OpenWiki `workshop`, `openwiki/week-policy.md`, sekcja `finance-week`. Tydzień zaczyna się w poniedziałek o 06:00 czasu lokalnego biura i kończy przed 06:00 następnego poniedziałku. Każde biuro ma własną strefę. Rezerwacje liczy się według godziny rozpoczęcia.
- Implementacja: w kodzie aplikacji nie ma logiki tygodnia finansowego poza wywołaniami `FinanceWeek` w `RoomsController.Availability`. Ta metoda wyznacza dzień i północ kolejnego dnia, a nie tydzień.
- Biblioteka `Rezerwo.Finance.Weeks` (`FinanceWeek`) udostępnia:
  - `DateOnly LocalDay(DateTimeOffset instant, TimeZoneInfo zone)`: lokalna data w strefie.
  - `DateTimeOffset FollowingMidnightUtc(DateOnly day, TimeZoneInfo zone)`: północ następnego dnia w UTC.
  - `(DateTime start, DateTime endExclusive) Bounds(DateOnly date, TimeZoneInfo zone)`: poniedziałek 06:00 tygodnia zawierającego `date` i poniedziałek 06:00 tygodnia następnego. Wartości są czasem ściennym bez strefy. Parametr `zone` służy tylko do sprawdzenia `null`.
- Istnieje też `OccupancyWindow.ForOffice` (`api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs`), który liczy tydzień od północy poniedziałku. Nie odpowiada regule REZ-101.

## Poprawki do planu

1. **`FinanceWeek.LocalDay`**: plan mówi, że zwraca chwilę `DateTime` w UTC. Zwraca `DateOnly`. Uzasadnienie: dekompilacja sygnatury i użycie w `RoomsController.cs:61`.
2. **`FinanceWeek.Bounds`**: plan mówi, że granice można użyć bez przeliczania strefy. To błąd. Zwracany `DateTime` jest czasem ściennym biura, więc trzeba go przeliczyć przez `TimeZoneInfo.ConvertTimeToUtc(..., zone)`. Uzasadnienie: ciało metody, które nie używa `zone` poza sprawdzeniem `null`.
3. **Wyznaczenie tygodnia dla chwil przed 06:00**: plan używa `LocalDay(now, zone)`. Dla poniedziałku 03:00 `Bounds` zwróciłby bieżący poniedziałek 06:00, czyli późniejszy niż `now`. Trzeba odjąć 6 godzin od czasu lokalnego przed wyznaczeniem daty. Uzasadnienie: reguła 06:00 z wiki i brak tej logiki w `FinanceWeek`.
4. **Strefa biura w `RoomRow`**: plan zakłada, że strefa jest dostępna przez projekcję `RoomRow`. `RoomRow` nie ma `time_zone`, a zapytanie w `List` nie łączy się z `offices`. Trzeba dodać pole i `JOIN offices o ON o.id=r.office_id`, jak w `RoomsController.Availability` i `BookingService`. Uzasadnienie: `RoomsController.cs:20-22` i `:78-86`.
5. **`TimeProvider` w kontrolerze**: `RoomsController(Db db)` nie ma `TimeProvider`. Trzeba dodać parametr. `Program.cs:10` rejestruje `TimeProvider.System`, a `ApiFactory.cs:26-27` podmienia go na `FakeTimeProvider`.
6. **Filtry**: w `List` `officeId` działa jako dokładne porównanie `office_id=@officeId`. Bez rozróżniania wielkości liter działa tylko `equipment` (`StringComparer.OrdinalIgnoreCase`, `RoomsController.cs:33`). Plan w jednym zdaniu łączy oba filtry, więc należy go rozdzielić.
7. **Zakres `Room`**: `Room` używany jest tylko w `RoomsController.List` (`RoomModels.cs:3`, `RoomsController.cs:35`). Dodanie `weekly_booking_count` nie wpływa na inne trasy.
8. **Parametry dat**: `starts_at_utc` jest zapisywane jako `DateTime` (`BookingService.cs:48-61`, `SqliteExtensions.cs:165-180`). Parametry porównania muszą być `DateTime` z `.UtcDateTime`, a nie `DateTimeOffset`.
9. **Test zegara**: `ApiFactory.Clock` to `FakeTimeProvider` (`ApiFactory.cs:16-18`). Plan wymienia `Clock.AdjustTime`. W repozytorium takiej metody nie ma i nie jest używana. Nie mogę potwierdzić API pakietu `Microsoft.Extensions.TimeProvider.Testing` 9.10.0, bo nie ma go w lokalnym cache NuGet. Przed użyciem trzeba sprawdzić jego metody (np. przez `dotnet build` z przywróconym pakietem lub przez dokumentację).

## Niepotwierdzone

- Identyfikatory i nazwy sal w Warszawie oraz ich biura: nie odczytałem ich z `SqliteExtensions.cs`. Sala `Tejo` w biurze 2 (`LIS`, `Europe/Lisbon`) występuje w `HttpSmokeTests.cs`.
- Zachowanie `AddHours(-6)` w dniach zmiany czasu (DST): nie przetestowane.
- Porównanie tekstowe `starts_at_utc` przy wartościach z ułamkami sekund: nie zweryfikowane. Dane seedowane są bez ułamków.
- Wszystkie wnioski o API biblioteki pochodzą z dekompilacji, nie z LSP. Dekompilacja pokazuje sygnatury, ale nie dokumentację.

## Zgodność z AGENTS.md

Plan pozostaje szkicem do przeglądu i nie jest do implementacji przed W4. Nie czytałem `.env`, baz `*.db` ani katalogu `backup/`.
