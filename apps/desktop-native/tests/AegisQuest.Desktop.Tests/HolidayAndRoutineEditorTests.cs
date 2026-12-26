using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class HolidayAndRoutineEditorTests
{
    [Fact]
    public void ParseOpenHolidaysJson_ParsesDateRangeAndName()
    {
        const string json = """
            [
              {
                "id": "sk-summer-2026",
                "startDate": "2026-07-01",
                "endDate": "2026-08-31",
                "name": [{ "language": "EN", "text": "Summer Holidays" }]
              }
            ]
            """;

        var entries = HolidayCalendarService.ParseOpenHolidaysJson(json, HolidayKind.SchoolHoliday, "SK");

        Assert.Single(entries);
        Assert.Equal("Summer Holidays", entries[0].Name);
        Assert.Equal("2026-07-01", entries[0].StartDate);
        Assert.Equal("2026-08-31", entries[0].EndDate);
        Assert.Equal(HolidayKind.SchoolHoliday, entries[0].Kind);
        Assert.Equal("SK", entries[0].CountryCode);
    }

    [Fact]
    public void ParseNagerDateJson_ParsesLocalNameAndDate()
    {
        const string json = """
            [
              {
                "date": "2026-05-01",
                "localName": "Sviatok práce",
                "name": "Labour Day"
              }
            ]
            """;

        var entries = HolidayCalendarService.ParseNagerDateJson(json, "SK");

        Assert.Single(entries);
        Assert.Equal("Sviatok práce", entries[0].Name);
        Assert.Equal("2026-05-01", entries[0].StartDate);
        Assert.Equal(HolidayKind.PublicHoliday, entries[0].Kind);
    }

    [Fact]
    public void IsDateInHolidayKind_TreatsFamilyVacationAsSchoolHoliday()
    {
        var holidays = new List<HolidayEntry>
        {
            new("vac-1", "Dovolenka Tatry", "2026-03-10", "2026-03-14", HolidayKind.FamilyVacation, "SK")
        };

        Assert.True(HolidayCalendarService.IsDateInHolidayKind("2026-03-12", holidays, HolidayKind.FamilyVacation));
        Assert.True(HolidayCalendarService.IsDateInHolidayKind("2026-03-12", holidays, HolidayKind.SchoolHoliday));
        Assert.False(HolidayCalendarService.IsDateInHolidayKind("2026-03-12", holidays, HolidayKind.PublicHoliday));
        Assert.False(HolidayCalendarService.IsDateInHolidayKind("2026-03-15", holidays, HolidayKind.SchoolHoliday));
    }

    [Fact]
    public void SchoolRoutine_SkipsOnPublicAndSchoolHolidays()
    {
        var school = RoutineEvaluator.BuildTemplates().Single(r => r.Name == "Škola");
        var holidays = HolidayCalendarService.BuildOfflineDefaults("SK", 2026);

        // Normal Wednesday in April during school hours -> active
        Assert.True(RoutineEvaluator.IsRoutineActive(school, new TimeSpan(9, 30, 0), DayOfWeek.Wednesday, "2026-04-15", holidays));
        // Public holiday (May 1, Friday) -> skipped
        Assert.False(RoutineEvaluator.IsRoutineActive(school, new TimeSpan(9, 30, 0), DayOfWeek.Friday, "2026-05-01", holidays));
        // Summer school break (July 15, Wednesday) -> skipped
        Assert.False(RoutineEvaluator.IsRoutineActive(school, new TimeSpan(9, 30, 0), DayOfWeek.Wednesday, "2026-07-15", holidays));
    }

    [Fact]
    public void HolidaysRoutine_ActivatesOnlyOnSchoolHolidays()
    {
        var vacationTemplate = RoutineEvaluator.BuildTemplates().Single(r => r.Name == "Prázdniny");
        vacationTemplate.IsEnabled = true;
        var holidays = HolidayCalendarService.BuildOfflineDefaults("SK", 2026);

        Assert.False(RoutineEvaluator.IsRoutineActive(vacationTemplate, new TimeSpan(12, 0, 0), DayOfWeek.Wednesday, "2026-04-15", holidays));
        Assert.True(RoutineEvaluator.IsRoutineActive(vacationTemplate, new TimeSpan(12, 0, 0), DayOfWeek.Wednesday, "2026-07-15", holidays));
    }

    [Fact]
    public void RoutineEvaluator_EvaluatesExactSelectedDaysSubset()
    {
        var routine = new RoutineRule
        {
            Id = "mon-wed-fri",
            Name = "Krúžok",
            IsEnabled = true,
            SelectedDays = [1, 3, 5],
            StartTime = "16:00",
            EndTime = "18:00"
        };

        Assert.True(RoutineEvaluator.IsRoutineActive(routine, new TimeSpan(16, 30, 0), DayOfWeek.Monday, "2026-04-13"));
        Assert.False(RoutineEvaluator.IsRoutineActive(routine, new TimeSpan(16, 30, 0), DayOfWeek.Tuesday, "2026-04-14"));
        Assert.True(RoutineEvaluator.IsRoutineActive(routine, new TimeSpan(16, 30, 0), DayOfWeek.Wednesday, "2026-04-15"));
        Assert.False(RoutineEvaluator.IsRoutineActive(routine, new TimeSpan(16, 30, 0), DayOfWeek.Thursday, "2026-04-16"));
        Assert.True(RoutineEvaluator.IsRoutineActive(routine, new TimeSpan(16, 30, 0), DayOfWeek.Friday, "2026-04-17"));
    }

    [Fact]
    public void ParentCenterViewModel_EditsExistingRoutineInPlace()
    {
        var savedCount = 0;
        var vm = new ParentCenterViewModel(
            new DummyBridgeClient(),
            new DummyAppsScanner(),
            () => { },
            () => { },
            () => savedCount++);

        var school = vm.RoutineTemplates.Single(t => t.Name == "Škola");
        vm.AddRoutineFromTemplateCommand.Execute(school);
        Assert.Single(vm.Routines);

        var created = vm.Routines[0];
        vm.OpenEditRoutineEditorCommand.Execute(created);
        Assert.True(vm.IsRoutineEditorOpen);

        vm.EditorRoutineName = "Škola (upravená)";
        vm.EditorDayFri = false;
        vm.EditorBonusMinutes = 20;
        vm.SaveEditedRoutineCommand.Execute(null);

        Assert.False(vm.IsRoutineEditorOpen);
        Assert.Single(vm.Routines);
        Assert.Equal(created.Id, vm.Routines[0].Id);
        Assert.Equal("Škola (upravená)", vm.Routines[0].Name);
        Assert.DoesNotContain(5, vm.Routines[0].SelectedDays);
        Assert.Equal(20, vm.Routines[0].BonusMinutes);
        Assert.Equal(2, savedCount);
    }

    private sealed class DummyBridgeClient : ILocalAgentBridgeClient
    {
        public string BaseUrl => LocalAgentBridgeClient.DefaultBaseUrl;
        public bool HasBearerToken => true;
        public Task<AgentBridgeStatus> CheckHealthAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(false, false, "offline"));
        public Task<AgentBridgeStatus> GetStatusAsync(CancellationToken ct = default) =>
            Task.FromResult(new AgentBridgeStatus(false, false, "offline"));
    }

    private sealed class DummyAppsScanner : IInstalledAppsScanner
    {
        public IReadOnlyList<DetectedDesktopApp> ScanInstalledApps() => [];
    }
}
