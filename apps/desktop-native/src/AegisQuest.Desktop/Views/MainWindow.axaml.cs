using Avalonia.Controls;
using Avalonia.Threading;
using AegisQuest.Desktop.Services;
using AegisQuest.Desktop.ViewModels;

namespace AegisQuest.Desktop.Views;

/// <summary>
/// Shell window hosting Onboarding, Kid-Friendly Child Mode, and Parent Control Center,
/// plus a live 1-second screen-time metering timer (disabled on Parent-Only devices).
/// </summary>
public sealed partial class MainWindow : Window
{
    private readonly DispatcherTimer _screenTimeTimer;

    public MainWindow()
    {
        InitializeComponent();
        _screenTimeTimer = new DispatcherTimer
        {
            Interval = TimeSpan.FromSeconds(1)
        };
        _screenTimeTimer.Tick += OnScreenTimeTick;
        Opened += (_, _) => _screenTimeTimer.Start();
        Closed += (_, _) => _screenTimeTimer.Stop();
    }

    private void OnScreenTimeTick(object? sender, EventArgs e)
    {
        if (DataContext is not MainWindowViewModel vm)
            return;

        vm.ParentCenter.RefreshTotpCommand.Execute(null);

        if (vm.ParentCenter.IsParentOnlyDevice)
            return;

        if (LiveScreenTimeMeter.TickSecond(vm.ChildMode.ActiveChild, vm.CurrentMode))
            vm.ChildMode.RefreshDerivedState();
    }
}
