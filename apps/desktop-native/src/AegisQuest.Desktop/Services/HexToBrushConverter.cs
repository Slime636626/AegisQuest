using System.Globalization;
using Avalonia.Data.Converters;
using Avalonia.Media;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Converts a hex color string (such as <c>#22C55E</c>, <c>#EAB308</c>, or <c>#EF4444</c>)
/// into an Avalonia <see cref="SolidColorBrush"/> for compiled bindings.
/// </summary>
public sealed class HexToBrushConverter : IValueConverter
{
    public static readonly HexToBrushConverter Instance = new();

    public object? Convert(object? value, Type targetType, object? parameter, CultureInfo culture)
    {
        if (value is string hex && Color.TryParse(hex, out var color))
            return new SolidColorBrush(color);

        return new SolidColorBrush(Color.Parse("#22C55E"));
    }

    public object? ConvertBack(object? value, Type targetType, object? parameter, CultureInfo culture) =>
        throw new NotSupportedException();
}
