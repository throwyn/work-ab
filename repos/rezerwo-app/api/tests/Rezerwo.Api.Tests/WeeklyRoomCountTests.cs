using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Dapper;
using Microsoft.Extensions.DependencyInjection;
using Rezerwo.Api.Infrastructure;

namespace Rezerwo.Api.Tests;

[TestFixture]
public sealed class WeeklyRoomCountTests
{
    // Dec 2026: Europe/Warsaw is CET (UTC+1), Europe/Lisbon is WET (UTC+0).
    // Monday 2026-12-07 06:00 Warsaw = 05:00Z; Monday 2026-12-07 06:00 Lisbon = 06:00Z.
    // Monday 2026-12-14 06:00 Warsaw = 05:00Z; Monday 2026-12-14 06:00 Lisbon = 06:00Z.

    [Test]
    public async Task Warsaw_and_Lisbon_use_their_own_week_boundaries()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        ReplaceBookings(
            app,
            // Inside the Warsaw week (06:30 local) but before the Lisbon week (05:30 Lisbon).
            new BookingFixture(1, Utc(2026, 12, 7, 5, 30)),
            new BookingFixture(7, Utc(2026, 12, 7, 5, 30))
        );
        app.Clock.SetUtcNow(Utc(2026, 12, 9, 11, 0));

        var counts = await WeeklyCounts(client, "/rooms");

        Assert.That(counts["Wisła"], Is.EqualTo(1));
        Assert.That(counts["Tejo"], Is.EqualTo(0));
    }

    [Test]
    public async Task Start_is_inclusive_and_end_is_exclusive_at_monday_0600_local()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        ReplaceBookings(
            app,
            // Warsaw: exactly Monday 06:00 local starts the week, so it is counted.
            new BookingFixture(1, Utc(2026, 12, 7, 5, 0)),
            // Warsaw: one second before next Monday 06:00 local is still this week, so it is counted.
            new BookingFixture(1, Utc(2026, 12, 14, 4, 59, 59)),
            // Warsaw: exactly next Monday 06:00 local belongs to the next week, so it is not counted.
            new BookingFixture(1, Utc(2026, 12, 14, 5, 0)),
            // Lisbon: exactly Monday 06:00 local starts the week, so it is counted.
            new BookingFixture(7, Utc(2026, 12, 7, 6, 0)),
            // Lisbon: one second before next Monday 06:00 local is counted.
            new BookingFixture(7, Utc(2026, 12, 14, 5, 59, 59)),
            // Lisbon: exactly next Monday 06:00 local is not counted.
            new BookingFixture(7, Utc(2026, 12, 14, 6, 0))
        );
        app.Clock.SetUtcNow(Utc(2026, 12, 9, 11, 0));

        var counts = await WeeklyCounts(client, "/rooms");

        Assert.That(counts["Wisła"], Is.EqualTo(2));
        Assert.That(counts["Tejo"], Is.EqualTo(2));
    }

    [Test]
    public async Task Booking_that_started_before_the_week_but_overlaps_it_is_not_counted()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        ReplaceBookings(
            app,
            // Starts Monday 05:30 Warsaw (before the week) and ends Monday 06:30 Warsaw (inside it).
            new BookingFixture(1, Utc(2026, 12, 7, 4, 30)),
            // Starts Sunday 23:00 Warsaw, fully before the week.
            new BookingFixture(1, Utc(2026, 12, 6, 22, 0))
        );
        app.Clock.SetUtcNow(Utc(2026, 12, 9, 11, 0));

        var counts = await WeeklyCounts(client, "/rooms");

        Assert.That(counts["Wisła"], Is.EqualTo(0));
    }

    [Test]
    public async Task Monday_0300_local_belongs_to_the_previous_week()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        // Monday 2026-12-07 06:30 Warsaw (05:30Z): inside the previous week only, the only booking in phase one.
        ReplaceBookings(app, new BookingFixture(1, Utc(2026, 12, 7, 5, 30)));

        // Monday 2026-12-14 03:00 Warsaw is 02:00Z. The current office week started 2026-12-07 06:00 Warsaw,
        // so the booking above is counted. Without the 6-hour shift the window would start 2026-12-14 and count 0.
        app.Clock.SetUtcNow(Utc(2026, 12, 14, 2, 0));
        var beforeSix = await WeeklyCounts(client, "/rooms");
        Assert.That(beforeSix["Wisła"], Is.EqualTo(1));

        // Monday 2026-12-14 06:30 Warsaw (05:30Z): inside the new week, added for phase two.
        // Monday 2026-12-14 07:00 Warsaw is 06:00Z. The new week has started, so only its booking is counted.
        ReplaceBookings(
            app,
            new BookingFixture(1, Utc(2026, 12, 7, 5, 30)),
            new BookingFixture(1, Utc(2026, 12, 14, 5, 30))
        );
        app.Clock.SetUtcNow(Utc(2026, 12, 14, 6, 0));
        var afterSix = await WeeklyCounts(client, "/rooms");
        Assert.That(afterSix["Wisła"], Is.EqualTo(1));
    }

    [Test]
    public async Task Monday_0559_59_local_belongs_to_the_previous_week()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        ReplaceBookings(
            app,
            // Monday 2026-12-07 06:30 Warsaw: inside the previous week only.
            new BookingFixture(1, Utc(2026, 12, 7, 5, 30)),
            // Monday 2026-12-14 05:59:59 Warsaw: one second before the boundary, still the previous week.
            new BookingFixture(1, Utc(2026, 12, 14, 4, 59, 59)),
            // Monday 2026-12-14 06:00 Warsaw: exactly the boundary, belongs to the current week.
            new BookingFixture(1, Utc(2026, 12, 14, 5, 0))
        );

        // Monday 2026-12-14 05:59:59 Warsaw is 04:59:59Z.
        app.Clock.SetUtcNow(Utc(2026, 12, 14, 4, 59, 59));
        var counts = await WeeklyCounts(client, "/rooms");

        Assert.That(counts["Wisła"], Is.EqualTo(2));
    }

    [Test]
    public async Task Cancelled_bookings_are_not_counted_and_rooms_without_bookings_show_zero()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        ReplaceBookings(
            app,
            new BookingFixture(1, Utc(2026, 12, 9, 9, 0), "cancelled"),
            new BookingFixture(1, Utc(2026, 12, 9, 10, 0))
        );
        app.Clock.SetUtcNow(Utc(2026, 12, 9, 11, 0));

        var counts = await WeeklyCounts(client, "/rooms");

        Assert.That(counts["Wisła"], Is.EqualTo(1));
        Assert.That(counts["Warta"], Is.EqualTo(0));
    }

    [Test]
    public async Task Office_filter_is_exact_and_equipment_filter_is_case_insensitive()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        ReplaceBookings(app, new BookingFixture(7, Utc(2026, 12, 9, 10, 0)));
        app.Clock.SetUtcNow(Utc(2026, 12, 9, 11, 0));

        var lisbon = await WeeklyCounts(client, "/rooms?officeId=2");
        Assert.That(lisbon.Keys, Is.EquivalentTo(new[] { "Tejo", "Douro", "Sado" }));
        Assert.That(lisbon["Tejo"], Is.EqualTo(1));

        var projector = await WeeklyCounts(client, "/rooms?officeId=2&equipment=PROJEKTOR");
        Assert.That(projector.Keys, Is.EquivalentTo(new[] { "Tejo" }));
        Assert.That(projector["Tejo"], Is.EqualTo(1));

        var warsawVideo = await WeeklyCounts(client, "/rooms?officeId=1&equipment=wideokonferencja");
        Assert.That(
            warsawVideo.Keys,
            Is.EquivalentTo(new[] { "Wisła", "Odra", "Narew" })
        );
    }

    [Test]
    public async Task Only_rooms_route_exposes_weekly_booking_count()
    {
        using var app = new ApiFactory();
        using var client = CreateClient(app);
        var rooms = await client.GetFromJsonAsync<JsonElement[]>("/rooms");
        Assert.That(rooms!.All(room => room.TryGetProperty("weekly_booking_count", out _)), Is.True);

        var offices = await client.GetStringAsync("/offices");
        Assert.That(offices, Does.Not.Contain("weekly_booking_count"));

        var roomId = rooms!.First().GetProperty("id").GetInt32();
        using var availability = await client.GetAsync(
            $"/rooms/{roomId}/availability?date=2026-12-09"
        );
        Assert.That(availability.StatusCode, Is.EqualTo(HttpStatusCode.OK));
        Assert.That(
            await availability.Content.ReadAsStringAsync(),
            Does.Not.Contain("weekly_booking_count")
        );
    }

    private static HttpClient CreateClient(ApiFactory app)
    {
        var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-User-Id", "1");
        return client;
    }

    private static DateTime Utc(int year, int month, int day, int hour, int minute, int second = 0) =>
        new(year, month, day, hour, minute, second, DateTimeKind.Utc);

    private static async Task<Dictionary<string, int>> WeeklyCounts(HttpClient client, string path)
    {
        var rooms = await client.GetFromJsonAsync<JsonElement[]>(path);
        return rooms!.ToDictionary(
            room => room.GetProperty("name").GetString()!,
            room => room.GetProperty("weekly_booking_count").GetInt32()
        );
    }

    // Replaces seeded bookings so every count is determined by the fixtures of this test.
    private static void ReplaceBookings(ApiFactory app, params BookingFixture[] fixtures)
    {
        // The seed runs when the host starts, so the client must be created before this call.
        using var c = app.Services.GetRequiredService<Db>().Open();
        c.Execute("DELETE FROM bookings");
        foreach (var f in fixtures)
        {
            var end = f.StartUtc.AddHours(1);
            c.Execute(
                "INSERT INTO bookings(room_id,organizer_id,cost_center_id,title,attendees_count,"
                    + "starts_at_utc,ends_at_utc,status,cost_minor,cancellation_fee_minor,"
                    + "created_at_utc,cancelled_at_utc) VALUES(@RoomId,1,1,'Test',1,@StartUtc,"
                    + "@EndUtc,@Status,0,0,@CreatedUtc,@CancelledUtc)",
                new
                {
                    f.RoomId,
                    f.StartUtc,
                    EndUtc = end,
                    f.Status,
                    CreatedUtc = f.StartUtc.AddDays(-1),
                    CancelledUtc = f.Status == "cancelled" ? f.StartUtc.AddHours(-1) : (DateTime?)null,
                }
            );
        }
    }

    private sealed record BookingFixture(int RoomId, DateTime StartUtc, string Status = "confirmed");
}
