namespace KhduSouvenirShop.API.Services
{
    /// <summary>
    /// Сервіс керування прапорцями функцій із кешуванням у пам'яті:
    /// читання стану та зміна значень без деплою.
    /// </summary>
    public interface IFeatureService
    {
        // Усі прапорці з їхнім поточним станом
        Task<IReadOnlyDictionary<string, bool>> GetAllAsync();

        // Стан одного прапорця (false, якщо прапорець невідомий)
        Task<bool> IsEnabledAsync(string name);

        // Зміна значення прапорця із записом у БД та інвалідацією кеша
        Task SetAsync(string name, bool enabled, int? userId);

        // Чи є назва відомим прапорцем
        bool IsKnown(string name);
    }
}
