using Avalonia;
using Avalonia.Controls;
using Avalonia.Controls.ApplicationLifetimes;
using Avalonia.Markup.Xaml;
using Avalonia.Styling;
using Microsoft.Extensions.DependencyInjection;
using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;
using AegisQuest.Desktop.Views;

namespace AegisQuest.Desktop;

/// <summary>
/// Root Avalonia application class configuring DI services, live theme switching, and the native main window.
/// </summary>
public sealed partial class App : Application
{
    private ServiceProvider? _services;

    public override void Initialize() => AvaloniaXamlLoader.Load(this);

    /// <summary>
    /// Applies the selected <see cref="ThemePreference"/> live across the entire Avalonia application.
    /// </summary>
    public static void ApplyTheme(ThemePreference preference)
    {
        if (Current is null)
            return;

        Current.RequestedThemeVariant = preference switch
        {
            ThemePreference.Light => ThemeVariant.Light,
            ThemePreference.Dark => ThemeVariant.Dark,
            _ => ThemeVariant.Default
        };
    }

    public override void OnFrameworkInitializationCompleted()
    {
        if (ApplicationLifetime is IClassicDesktopStyleApplicationLifetime desktop)
        {
            var mainWindow = new MainWindow();

            var services = new ServiceCollection();
            services.AddSingleton(_ => new HttpClient { Timeout = TimeSpan.FromSeconds(15) });
            services.AddSingleton<IFirebaseAuthClient>(sp =>
                new FirebaseAuthRestClient(sp.GetRequiredService<HttpClient>()));
            services.AddSingleton<ILocalAgentBridgeClient>(sp =>
                new LocalAgentBridgeClient(sp.GetRequiredService<HttpClient>()));
            services.AddSingleton<IInstalledAppsScanner, DesktopInstalledAppsScanner>();
            services.AddSingleton<QuestProofValidator>();
            services.AddSingleton<ILocalStateStore, JsonLocalStateStore>();
            services.AddSingleton<IFilePickerService>(_ =>
                new AvaloniaFilePickerService(() => TopLevel.GetTopLevel(mainWindow)));
            services.AddSingleton<MainWindowViewModel>();

            _services = services.BuildServiceProvider();

            var mainVm = _services.GetRequiredService<MainWindowViewModel>();
            ApplyTheme(mainVm.ParentCenter.ThemePreference);
            mainWindow.DataContext = mainVm;
            desktop.MainWindow = mainWindow;
            desktop.Exit += (_, _) => _services.Dispose();
        }

        base.OnFrameworkInitializationCompleted();
    }
}
