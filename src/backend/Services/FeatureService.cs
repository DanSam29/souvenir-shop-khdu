using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using KhduSouvenirShop.API.Data;
using KhduSouvenirShop.API.Models;

namespace KhduSouvenirShop.API.Services
{
    /// <summary>
    /// Реалізація <see cref="IFeatureService"/>: значення за замовчуванням беруться з конфігурації,
    /// runtime-перевизначення — з таблиці featureflags. Результат кешується в <see cref="IMemoryCache"/>
    /// на короткий TTL, а при зміні прапорця кеш одразу інвалідується — тож перемикання
    /// набуває чинності без перезапуску застосунку.
    /// </summary>
    public class FeatureService : IFeatureService
    {
        private const string CacheKey = "feature_flags";
        private readonly AppDbContext _dbContext;
        private readonly IConfiguration _configuration;
        private readonly IMemoryCache _cache;
        private readonly TimeSpan _cacheTtl;

        public FeatureService(AppDbContext dbContext, IConfiguration configuration, IMemoryCache cache)
        {
            _dbContext = dbContext;
            _configuration = configuration;
            _cache = cache;
            var ttlSeconds = configuration.GetValue<int?>("Features:CacheTtlSeconds") ?? 300;
            _cacheTtl = TimeSpan.FromSeconds(ttlSeconds > 0 ? ttlSeconds : 300);
        }

        public bool IsKnown(string name) => FeatureFlags.Resolve(name) != null;

        public async Task<IReadOnlyDictionary<string, bool>> GetAllAsync()
        {
            if (_cache.TryGetValue(CacheKey, out Dictionary<string, bool>? cached) && cached != null)
            {
                return cached;
            }
            // Значення за замовчуванням — з конфігурації (appsettings)
            var result = FeatureFlags.All
                .ToDictionary(name => name, name => _configuration.GetValue<bool>(FeatureFlags.ConfigKey(name)));
            // Runtime-перевизначення — з БД
            var rows = await _dbContext.FeatureFlags.AsNoTracking().ToListAsync();
            foreach (var row in rows)
            {
                var canonical = FeatureFlags.Resolve(row.Name);
                if (canonical != null)
                {
                    result[canonical] = row.IsEnabled;
                }
            }
            _cache.Set(CacheKey, result, _cacheTtl);
            return result;
        }

        public async Task<bool> IsEnabledAsync(string name)
        {
            var flags = await GetAllAsync();
            return flags.TryGetValue(name, out var enabled) && enabled;
        }

        public async Task SetAsync(string name, bool enabled, int? userId)
        {
            var canonical = FeatureFlags.Resolve(name) ?? name;
            var row = await _dbContext.FeatureFlags.FirstOrDefaultAsync(f => f.Name == canonical);
            if (row == null)
            {
                row = new FeatureFlag { Name = canonical, IsEnabled = enabled };
                await _dbContext.FeatureFlags.AddAsync(row);
            }
            else
            {
                row.IsEnabled = enabled;
            }
            row.UpdatedAt = DateTime.UtcNow;
            row.UpdatedBy = userId;
            await _dbContext.SaveChangesAsync();
            // Одразу скидаємо кеш, щоб зміна діяла без деплою
            _cache.Remove(CacheKey);
        }
    }
}
