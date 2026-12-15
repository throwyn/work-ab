# REZ-101: mapa zależności dla zmiany początku tygodnia

Zakres: zmiana początku tygodnia biura z poniedziałku 00:00 na poniedziałek 06:00 czasu lokalnego (plan `.plans/REZ-101.md`) oraz nowe pole w `GET /rooms`. Kod nie został zmieniony.

Testów nie uruchomiono. `dotnet restore` nie działa w tym środowisku (`NU1301`, `.plans/REZ-101-review.md`), a testy e2e wymagają Chromium. Wszystkie wnioski opierają się na czytaniu kodu.

Ścieżki są względem `repos/`. Oznaczenia:
- **[ustalone]** - sprawdzone w pliku, grepie lub dokumentacji, z podaniem miejsca.
- **[przypuszczenie]** - wynika z kodu, ale nie zweryfikowane.

Sprawdzenia wykonane przez agentów Haiku (po jednym na repo, tylko odczyt) zaznaczam jako **[agent]**. Te najważniejsze potwierdziłem ręcznie.

## 1. Konflikt reguły tygodnia (najważniejsze)

| Źródło | Początek tygodnia | Miejsce |
|---|---|---|
| OpenWiki `workshop`, `openwiki/week-policy.md`, `finance-week` | poniedziałek 06:00 czasu biura | odczytane w tej sesji |
| `rezerwo-reports/definicje.md` | poniedziałek 00:00 czasu biura | linie 5-7, 9-11 |
| `rezerwo-reports/raport_tygodniowy.py` | poniedziałek 00:00 czasu biura | `_week_bounds`, linie 20-25 |
| `rezerwo-reports/tests/test_raport.py` | poniedziałek 00:00 | linie 43-54, 65-75 |
| `rezerwo-e2e/tests/fixtures/occupancy-response.ts` | poniedziałek 00:00 | linie 1-9 |
| `tickets/REZ-100.md` | licznik i raport tygodniowy mają pokazywać tę samą liczbę | linia 34 |

**[ustalone]** Po zmianie API i raport policzą różne tygodnie. Rezerwacja z poniedziałku między 00:00 a 06:00 czasu biura jest w raporcie w bieżącym tygodniu, a w API w poprzednim. Wymóg z REZ-100 o zgodności zostanie złamany.

**Decyzja potrzebna od właściciela reguły:** czy `definicje.md` i raport mają przejść na 06:00 zgodnie z wiki, czy API ma zostać na 00:00. Wiki według AGENTS.md jest źródłem reguł biznesowych, ale nie wiem, czy `definicje.md` jest już nieaktualne.

## 2. Nazwa pola

**[ustalone]** Plan nazywa pole `weekly_booking_count`. `definicje.md:23` wymaga nazwy `bookings_in_week` dla API i eksportów, tak jak JSON raportu (`raport_tygodniowy.py:72`). Trzeba wybrać jedną nazwę i uzgodnić ją z definicją.

## 3. Poprawki do planu wobec kodu

Te punkty wynikają z mojej analizy i z `.plans/REZ-101-review.md` (LSP i dekompilacja). Nie są jeszcze wprowadzone do planu.

- **[ustalone]** `FinanceWeek.LocalDay` zwraca `DateOnly`, a nie `DateTime` w UTC, jak pisze plan (`REZ-101.md`, krok 2). Potwierdza to użycie w `RoomsController.cs:61`, gdzie wynik jest przekazywany do `FollowingMidnightUtc`.
- **[ustalone]** `FinanceWeek.Bounds` zwraca czas ścienny bez strefy, więc przed porównaniem z `starts_at_utc` trzeba go przeliczyć na UTC. Plan tego nie zakłada (źródło: dekompilacja, `.plans/REZ-101-review.md`).
- **[ustalone]** Plan zakłada `Clock.AdjustTime`. Agent **[agent]** nie znalazł tej metody ani `SetUtcNow`/`Advance` w `api/tests`. `ApiFactory.Clock` to `FakeTimeProvider` seedowany na `2026-12-01T09:00Z` (`ApiFactory.cs:16-18`). Nazwę metody trzeba sprawdzić w przywróconym pakiecie `Microsoft.Extensions.TimeProvider.Testing` 9.10.0.
- **[ustalone]** `RoomsController` nie ma `TimeProvider` (`RoomsController.cs:11`, `RoomsController(Db db)`). Trzeba dodać parametr.
- **[ustalone]** Filtr `officeId` działa jako dokładne porównanie (`RoomsController.cs:22`). Bez rozróżniania wielkości liter działa tylko `equipment` (`RoomsController.cs:33`). Plan łączy oba filtry w jednym zdaniu.
- **[ustalone]** `RoomRow` nie ma `time_zone` (`RoomsController.cs:78-86`), a zapytanie nie łączy się z `offices`. Trzeba dodać `JOIN offices`.

## 4. rezerwo-app (`api/`, `web/`)

Agent **[agent]** i moje sprawdzenia dały spójny obraz: produkcyjna logika tygodnia w tym repo to tylko `OccupancyWindow` (00:00) i biblioteka `FinanceWeek`. Nie ma tu żadnej logiki 06:00.

| Plik i symbol | Skutek zmiany | Status |
|---|---|---|
| `api/src/Rezerwo.Api/Rooms/RoomsController.cs:14-44`, `List` | Zmieniana trasa `GET /rooms`: nowe pole, `TimeProvider`, strefa biura. | [ustalone] |
| `api/src/Rezerwo.Api/Rooms/RoomModels.cs:3-11`, `Room` | Dodanie pola. `Room` tworzony tylko w `RoomsController.cs:35` (agent **[agent]**). | [ustalone] |
| `api/src/Rezerwo.Api/Rooms/RoomsController.cs:46-75`, `Availability` | Używa `FinanceWeek.LocalDay` (linia 61) i `FollowingMidnightUtc` (linia 62) jako okna **dnia**. Jeśli zmiana tygodnia trafi do biblioteki, zmieni się dostępność sal. Plan zakłada tu semantykę tygodnia, co nie zgadza się z użyciem. | [ustalone] użycie; [przypuszczenie] skutek |
| `api/src/Rezerwo.Api/Rezerwo.Api.csproj:8-10` | Referencja do `../../lib/Rezerwo.Finance.Weeks.dll`. Plik binarny, bez źródła w repo. Agent widział w nim tylko `LocalDay` i `FollowingMidnightUtc`. | [ustalone] |
| `api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs:5-12`, `ForOffice` | Liczy tydzień od północy poniedziałku. **Brak wywołań w `src/`.** Jedyny wywołujący to test. | [ustalone] |
| `api/tests/Rezerwo.Api.Tests/OccupancyWindowTests.cs:9-17` | Pinuje północ poniedziałku (`2026-12-13T23:00Z`). Plik nie jest zmieniany, więc test przejdzie. Nie może być wzorem dla REZ-101. | [ustalone] |
| `api/src/Rezerwo.Api/Billing/BookingExportKey.cs:5-11`, `Build` | Klucz eksportu z `ISOWeek`, północ lokalna. **Brak wywołań w repo** (agent **[agent]**). | [ustalone] |
| `api/tests/Rezerwo.Api.Tests/HttpSmokeTests.cs:16, 36-40` | Sprawdza status 200 dla `/rooms`, filtr `officeId=2` i dostępność Tejo. Nie sprawdza zestawu pól. **Nie wykryje złego okna** w `Availability`, bo asercja to tylko 200. | [ustalone] |
| `api/tests/Rezerwo.Api.Tests/ApiFactory.cs:16-27` | `Clock` jako `FakeTimeProvider`. Produkcja rejestruje `TimeProvider.System` (`Program.cs:10`). | [ustalone] |
| `web/packages/api-client/src/index.ts:48-53`, `ApiRoom`, `mapRoom` | Mapuje tylko znane pola, więc nowe pole jest ignorowane. | [ustalone] |
| `web/packages/api-client/src/index.test.ts:10-25` | `toEqual` na zmapowanych salach. Dodatkowe pole API nie zmienia wyniku (agent **[agent]**). | [ustalone] |
| `web/apps/booking/components/BookingPage.tsx:62-75` | Wywołuje `/rooms` i `/rooms/{id}/availability`. Brak logiki tygodnia po stronie web (agent **[agent]**). | [ustalone] |
| `api/src/Rezerwo.Api/Rezerwo.Api.csproj` | Odwołuje się do `../../db/migrations`, a tego katalogu nie ma w repo (agent **[agent]**). Nie wpływa na REZ-101. | [ustalone] |

**[przypuszczenie]** Jeśli logika 06:00 trafi do `FinanceWeek`, `Availability` zacznie zwracać inne przedziały dla godzin 00:00-06:00. Źródła biblioteki nie widziałem, więc tego nie da się potwierdzić.

**[przypuszczenie]** Dodanie liczby przez join lub podzapytanie w `List` może zmienić projekcję `Select` (`RoomsController.cs:25-43`). Nie ma testu, który by to pokrył.

## 5. rezerwo-e2e

Agent **[agent]** sprawdził całe repo, a kluczowe linie potwierdziłem ręcznie.

| Plik i symbol | Skutek zmiany | Status |
|---|---|---|
| `tests/api-rooms.spec.ts:14-22` | **Test się zepsuje.** Sprawdza dokładny, posortowany zestaw kluczy sali. Nowe pole dodaje klucz. Plan tego testu nie wymienia. | [ustalone] |
| `playwright.config.ts:6` | Test `api-rooms` działa tylko z ustawionym `REZERWO_API_URL`. Domyślnie jest pomijany, więc błąd pojawi się tylko w przebiegu z API. | [ustalone] |
| `tests/support/booking-summary.ts:1-6`, `ledgerBucket` | Zaokrągla datę do poniedziałku przez `getUTCDay` bez godziny i strefy. Nie wyrazi granicy 06:00. Nie jest używany przez specyfikacje. | [ustalone] |
| `tests/fixtures/admin-kpi.json:7`, `nextGroupAt` | `2027-01-04T00:00:00+01:00` koduje granicę 00:00. Nie jest używany przez specyfikacje. | [ustalone] |
| `tests/fixtures/occupancy-response.ts:1-9` | Koduje granicę 00:00 (`occupancyAt` 23:00Z to poniedziałek 00:00 w Warszawie). Pole `bookings_in_week`. Nie jest używany przez testy. | [ustalone] |
| `tests/fixtures/finance-csv.ts:2-10` | Wiersze z poniedziałkami `2026-12-07` i `2026-12-14`. Nie są importowane, ale zmiana reguły może je unieważnić (agent **[agent]**). | [ustalone] |
| `tests/fixtures/dashboard-calendar.ts` | `firstDayOfWeek: 1` dotyczy kalendarza, nie liczenia. Bez wpływu. | [ustalone] |
| `tests/admin-rooms.spec.ts:11-23` | Sprawdza nagłówki `Sala, Pojemność, Stawka, Wyposażenie` i indeks kolumny `nth(2)`. Zmieni się tylko przy dodaniu kolumny w panelu managera. | [przypuszczenie] |

**Czego nie ma w e2e (agent [agent]):** żaden plik nie używa `weekly_booking_count`, `bookings_in_week` (poza fixture), `FinanceWeek`, `timezoneId`, `clock`. Żaden test nie sprawdza granic tygodnia. Żaden spec poza `api-rooms` nie wywołuje API. Skrypty w `package.json` nie zależą od reguły tygodnia.

## 6. rezerwo-reports

Agent **[agent]** przeczytał całe repo i nie otwierał bazy. Linie, które potwierdziłem ręcznie, oznaczam jako [ustalone].

| Plik i symbol | Skutek zmiany | Status |
|---|---|---|
| `definicje.md:5-7, 9-11, 23` | Definiuje tydzień od poniedziałku 00:00 i nazwę `bookings_in_week`. Zmiana w API bez zmiany tego pliku tworzy rozbieżność, której plik zakazuje. | [ustalone] |
| `raport_tygodniowy.py:20-25`, `_week_bounds` | Poniedziałek 00:00. Potrzebne przesunięcie o 6 godzin. | [ustalone] |
| `raport_tygodniowy.py:59-64`, `rows_for_report` | Bierze datę przez `.date()` (linia 63), więc godzina jest tracona. Poniedziałek 00:00-06:00 trafi do nowego tygodnia. Trzeba dodać logikę czasu. | [ustalone] |
| `raport_tygodniowy.py:70-72`, `rows_as_json` | Klucz JSON `bookings_in_week`. Zmiana nazwy zmieni wyjście dla konsumentów. | [ustalone] |
| `tests/test_raport.py:43-54`, `test_report_shows_new_week_at_0030_on_monday_office_time` | Asercja na linii 54 oczekuje 2 o 00:30. Przy 06:00 będzie 1. **Przestanie przechodzić.** | [ustalone] |
| `tests/test_raport.py:65-70`, `test_boundary_and_dst_week_end_are_local_boundaries` | Linia 70 oczekuje 1, bo rezerwacja `2026-12-13T23:00Z` (poniedziałek 00:00 w Warszawie) jest wykluczona. Przy 06:00 będzie 2. **Przestanie przechodzić.** | [ustalone] |
| `tests/test_raport.py:72-75`, część DST | Linia 75 oczekuje 1 dla tygodnia z 2026-03-23. Rezerwacja `2026-03-29T22:00Z` (poniedziałek 00:00 CEST) zmieni wynik. **Przestanie przechodzić.** | [ustalone] |
| `tests/test_raport.py:96-97`, `test_json_export_uses_bookings_in_week` | Asercja na klucz `bookings_in_week`. Zmiana nazwy łamie test. Dostosowanie testu ukryłoby regres, czego zakazuje AGENTS.md. | [ustalone] |
| `sql/manager_digest.sql:1-8` | Tydzień od `:local_today` przez `strftime('%w')`, filtr po dacie `booking_day_local`. Granulacja dnia nie wyrazi 06:00. Wymaga filtru po znaczniku czasu (agent **[agent]**). | [ustalone] |
| `sql/room_history.sql:3` | `strftime('%Y-P%W', booking_day_local)` przypisuje rezerwacje 00:00-06:00 do złego okresu (agent **[agent]**). | [ustalone] |
| `sql/office_utilization.sql:3` | `date_trunc('week', ...)`. Składnia PostgreSQL, a aplikacja używa SQLite. Trzeba przesunąć o 6 godzin, jeśli plik jest używany. | [ustalone] |
| `exports/finance_partition.py`, `tests/test_export_contract.py:3-8` | Siedmiodniowe kubełki od daty `2025-01-06`, bez godziny (agent **[agent]**). Agent uznał, że nie są zależne od reguły. | [przypuszczenie] |
| `exports/rolling_activity.py:4-5`, `sql/data_freshness.sql:3` | Okno kroczące 7 dni, nie tydzień biura. Bez wpływu. | [ustalone] |

**Testy w pamięci:** `tests/test_raport.py:8` używa `sqlite3.connect(":memory:")`, `pytest.ini:2` ustawia `pythonpath = .`, a `requirements.txt:2` zawiera `tzdata`. Agent **[agent]** uważa, że testy da się uruchomić bez bazy, ale nie uruchamiał `pytest`.

**[przypuszczenie]** Pliki w `sql/` nie są wywoływane przez kod Pythona w repo (agent **[agent]**, grep). Wyglądają na zapytania referencyjne. Tabele `room_occupancy_day`, `booking_fact`, `room_source` są zdefiniowane prawdopodobnie w `rezerwo-app`. Nie sprawdzono.

## 7. Czego nie sprawdzono

- Źródła `Rezerwo.Finance.Weeks.dll`. Nie wiadomo, czy zmiana tygodnia wpływa na `Availability`.
- Wyniki testów. Nie uruchomiono `pytest`, `npm test`, `dotnet test` ani `./check.sh`.
- Czy `definicje.md` jest zgodne z decyzją właściciela reguły.
- `web/apps/admin` pod kątem `bookings_in_week` i granicy tygodnia. Agent tego nie sprawdził.
- Dokładnych nazw metod pakietu `TimeProvider.Testing` 9.10.0.

## 8. Podsumowanie wpływu

1. **Pewne - e2e:** `tests/api-rooms.spec.ts:14-22` przestanie przechodzić po dodaniu pola (działa tylko z `REZERWO_API_URL`).
2. **Pewne - reports:** trzy asercje w `tests/test_raport.py` (linie 54, 70, 75) przestaną przechodzić po przejściu na 06:00. Test `test_json_export_uses_bookings_in_week` (linie 96-97) przestanie przechodzić po zmianie nazwy pola.
3. **Pewne - zgodność:** po zmianie na 06:00 API i raport policzą różnie rezerwacje z poniedziałku 00:00-06:00, co łamie wymóg z REZ-100.
4. **Pewne - nazwa:** `weekly_booking_count` (plan) nie zgadza się z `bookings_in_week` (`definicje.md`).
5. **Do decyzji:** która reguła obowiązuje: wiki 06:00 czy `definicje.md` 00:00.
6. **Przypuszczenie - dostępność:** wspólna logika `FinanceWeek` może zmienić `Availability`. Testy API tego nie wykryją, bo sprawdzają tylko status 200.
7. **Błąd w planie:** `FinanceWeek.LocalDay` zwraca `DateOnly`, a nie UTC; `Clock.AdjustTime` nie istnieje w repo. Plan wymaga poprawki przed implementacją.
