namespace KhduSouvenirShop.API.Services
{
    /// <summary>
    /// Системні назви прапорців функцій. Конфігурація (appsettings) визначає значення
    /// за замовчуванням, а БД — runtime-перевизначення без деплою.
    /// </summary>
    public static class FeatureFlags
    {
        public const string Stripe = "Stripe";
        public const string NovaPoshta = "NovaPoshta";
        public const string University = "University";
        public const string AnalyticsExport = "AnalyticsExport";

        // Повний перелік керованих прапорців
        public static readonly string[] All = { Stripe, NovaPoshta, University, AnalyticsExport };

        // Ключ конфігурації зі значенням за замовчуванням (напр. Features:StripeEnabled)
        public static string ConfigKey(string name) => $"Features:{name}Enabled";

        // Приведення назви до канонічного вигляду (без урахування регістру)
        public static string? Resolve(string name) =>
            All.FirstOrDefault(n => string.Equals(n, name, StringComparison.OrdinalIgnoreCase));
    }
}
