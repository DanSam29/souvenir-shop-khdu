using System.Diagnostics;
using System.Net.Sockets;
using KhduSouvenirShop.API.Data;
using KhduSouvenirShop.API.Models.Common;
using KhduSouvenirShop.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Stripe;

namespace KhduSouvenirShop.API.Controllers
{
    /// <summary>
    /// Статус інтеграцій та реальні перевірки доступності зовнішніх сервісів.
    /// Доступ: Administrator, SuperAdmin (матриця доступів Етапу 15).
    /// </summary>
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Administrator,SuperAdmin")]
    public class IntegrationsController : ControllerBase
    {
        // Статуси записів журналу листів (узгоджено з EmailService)
        private const string EmailStatusSent = "Sent";
        private const string EmailStatusFailed = "Failed";
        // Обмеження часу на TCP-перевірку SMTP, мс
        private const int SmtpProbeTimeoutMs = 5000;
        private readonly IConfiguration _configuration;
        private readonly AppDbContext _dbContext;
        private readonly INovaPoshtaService _novaPoshtaService;
        private readonly IFeatureService _featureService;
        private readonly ILogger<IntegrationsController> _logger;
        public IntegrationsController(
            IConfiguration configuration,
            AppDbContext dbContext,
            INovaPoshtaService novaPoshtaService,
            IFeatureService featureService,
            ILogger<IntegrationsController> logger)
        {
            _configuration = configuration;
            _dbContext = dbContext;
            _novaPoshtaService = novaPoshtaService;
            _featureService = featureService;
            _logger = logger;
        }
        [HttpGet("status")]
        public async Task<ActionResult> GetStatus()
        {
            var flags = await _featureService.GetAllAsync();
            var stripeEnabled = flags.GetValueOrDefault(FeatureFlags.Stripe);
            var stripeKey = !string.IsNullOrEmpty(_configuration["Stripe:SecretKey"]);
            var novaPoshtaEnabled = flags.GetValueOrDefault(FeatureFlags.NovaPoshta);
            var novaPoshtaKey = !string.IsNullOrEmpty(_configuration["NovaPoshta:ApiKey"]);
            var universityEnabled = flags.GetValueOrDefault(FeatureFlags.University);
            var domainsCount = _configuration.GetSection("University:AllowedDomains").Get<string[]>()?.Length ?? 0;
            var smtpEnabled = !string.IsNullOrEmpty(_configuration["Smtp:Server"]);
            var smtpConfigured = !string.IsNullOrEmpty(_configuration["Smtp:Username"])
                                 && !string.IsNullOrEmpty(_configuration["Smtp:Password"]);
            // Статистика надсилання листів із журналу SentEmails: за останню годину та добу
            var now = DateTime.UtcNow;
            var hourAgo = now.AddHours(-1);
            var dayAgo = now.AddDays(-1);
            var sentLastHour = await _dbContext.SentEmails
                .CountAsync(e => e.Status == EmailStatusSent && e.SentAt >= hourAgo);
            var sentLastDay = await _dbContext.SentEmails
                .CountAsync(e => e.Status == EmailStatusSent && e.SentAt >= dayAgo);
            var failedLastDay = await _dbContext.SentEmails
                .CountAsync(e => e.Status == EmailStatusFailed && e.SentAt >= dayAgo);

            var status = new
            {
                stripe = new
                {
                    // status: ok (увімкнено і налаштовано), degraded (увімкнено без ключа), disabled (вимкнено)
                    status = ResolveStatus(stripeEnabled, stripeKey),
                    enabled = stripeEnabled,
                    keyConfigured = stripeKey
                },
                novaPoshta = new
                {
                    status = ResolveStatus(novaPoshtaEnabled, novaPoshtaKey),
                    enabled = novaPoshtaEnabled,
                    keyConfigured = novaPoshtaKey
                },
                university = new
                {
                    // Університет не потребує ключа; degraded — якщо не задано жодного домену
                    status = !universityEnabled ? "disabled" : (domainsCount == 0 ? "degraded" : "ok"),
                    enabled = universityEnabled,
                    domainsCount
                },
                smtp = new
                {
                    status = !smtpEnabled ? "disabled" : (smtpConfigured ? "ok" : "degraded"),
                    enabled = smtpEnabled,
                    configured = smtpConfigured,
                    sentLastHour,
                    sentLastDay,
                    failedLastDay
                }
            };
            return Ok(ApiResponse<object>.SuccessResult(status));
        }

        // GET: api/Integrations/database — метрики підключеної БД (uptime, кількість запитів, з'єднання)
        [HttpGet("database")]
        public async Task<ActionResult> GetDatabaseStatus()
        {
            try
            {
                var connection = _dbContext.Database.GetDbConnection();
                if (connection.State != System.Data.ConnectionState.Open)
                {
                    await connection.OpenAsync();
                }
                using var command = connection.CreateCommand();
                command.CommandText =
                    "SHOW GLOBAL STATUS WHERE Variable_name IN ('Uptime','Queries','Threads_connected')";
                using var reader = await command.ExecuteReaderAsync();
                var values = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
                while (await reader.ReadAsync())
                {
                    if (long.TryParse(reader.GetString(1), out var parsed))
                    {
                        values[reader.GetString(0)] = parsed;
                    }
                }
                var uptime = values.TryGetValue("Uptime", out var u) ? u : 0;
                var queries = values.TryGetValue("Queries", out var q) ? q : 0;
                var connections = values.TryGetValue("Threads_connected", out var c) ? c : 0;
                var queriesPerSecond = uptime > 0 ? Math.Round((double)queries / uptime, 2) : 0;
                return Ok(ApiResponse<object>.SuccessResult(new
                {
                    status = "ok",
                    uptimeSeconds = uptime,
                    queries,
                    queriesPerSecond,
                    connections
                }));
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Не вдалося отримати метрики БД");
                return StatusCode(StatusCodes.Status500InternalServerError,
                    ApiResponse<object>.FailureResult("Не вдалося отримати метрики БД", "DatabaseError"));
            }
        }

        // GET: api/Integrations/test/stripe — перевірка ключа Stripe реальним запитом до API
        [HttpGet("test/stripe")]
        public async Task<ActionResult> TestStripe()
        {
            var secretKey = _configuration["Stripe:SecretKey"];
            if (string.IsNullOrWhiteSpace(secretKey))
            {
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("stripe", "degraded", "Ключ Stripe не налаштовано"), "Stripe: ключ відсутній"));
            }
            var stopwatch = Stopwatch.StartNew();
            try
            {
                StripeConfiguration.ApiKey = secretKey;
                var balance = await new BalanceService().GetAsync();
                stopwatch.Stop();
                var message = $"З'єднання успішне. Валют: {balance.Available?.Count ?? 0}";
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("stripe", "ok", message, stopwatch.ElapsedMilliseconds), "Stripe доступний"));
            }
            catch (StripeException ex)
            {
                stopwatch.Stop();
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("stripe", "error", ex.StripeError?.Message ?? ex.Message, stopwatch.ElapsedMilliseconds),
                    "Stripe недоступний"));
            }
        }

        // GET: api/Integrations/test/novaposhta — перевірка ключа Nova Poshta реальним запитом
        [HttpGet("test/novaposhta")]
        public async Task<ActionResult> TestNovaPoshta()
        {
            var apiKey = _configuration["NovaPoshta:ApiKey"];
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("novaPoshta", "degraded", "API-ключ Nova Poshta не налаштовано"), "Nova Poshta: ключ відсутній"));
            }
            var stopwatch = Stopwatch.StartNew();
            var cities = await _novaPoshtaService.GetCitiesAsync("Київ");
            stopwatch.Stop();
            var count = cities?.Count() ?? 0;
            if (count == 0)
            {
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("novaPoshta", "degraded",
                        "Запит виконано, але даних не отримано (перевірте ключ або ліміти)", stopwatch.ElapsedMilliseconds),
                    "Nova Poshta: немає даних"));
            }
            return Ok(ApiResponse<object>.SuccessResult(
                TestResult("novaPoshta", "ok", $"Отримано міст: {count}", stopwatch.ElapsedMilliseconds),
                "Nova Poshta доступний"));
        }

        // GET: api/Integrations/test/smtp — TCP-перевірка доступності SMTP-сервера
        [HttpGet("test/smtp")]
        public async Task<ActionResult> TestSmtp()
        {
            var smtp = _configuration.GetSection("Smtp");
            var host = smtp["Server"];
            var port = int.TryParse(smtp["Port"], out var parsedPort) ? parsedPort : 587;
            if (string.IsNullOrWhiteSpace(host))
            {
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("smtp", "degraded", "SMTP-сервер не налаштовано"), "SMTP: сервер відсутній"));
            }
            var stopwatch = Stopwatch.StartNew();
            try
            {
                using var client = new TcpClient();
                var connectTask = client.ConnectAsync(host, port);
                var completed = await Task.WhenAny(connectTask, Task.Delay(SmtpProbeTimeoutMs));
                stopwatch.Stop();
                if (completed != connectTask || !client.Connected)
                {
                    return Ok(ApiResponse<object>.SuccessResult(
                        TestResult("smtp", "error", $"Не вдалося з'єднатися з {host}:{port} за {SmtpProbeTimeoutMs} мс",
                            stopwatch.ElapsedMilliseconds),
                        "SMTP недоступний"));
                }
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("smtp", "ok", $"З'єднання з {host}:{port} успішне", stopwatch.ElapsedMilliseconds),
                    "SMTP доступний"));
            }
            catch (Exception ex)
            {
                stopwatch.Stop();
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("smtp", "error", ex.Message, stopwatch.ElapsedMilliseconds),
                    "SMTP недоступний"));
            }
        }

        // GET: api/Integrations/test/university — стан налаштувань інтеграції з University API
        [HttpGet("test/university")]
        public async Task<ActionResult> TestUniversity()
        {
            var enabled = await _featureService.IsEnabledAsync(FeatureFlags.University);
            var baseUrl = _configuration["University:BaseUrl"];
            var apiKey = _configuration["University:ApiKey"] ?? _configuration["UNIVERSITY_API_KEY"];
            var domainsCount = _configuration.GetSection("University:AllowedDomains").Get<string[]>()?.Length ?? 0;
            if (!enabled)
            {
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("university", "disabled", "Інтеграцію вимкнено"), "University API вимкнено"));
            }
            // У Development без BaseUrl/ApiKey працює детермінована заглушка
            if (string.IsNullOrWhiteSpace(baseUrl) && string.IsNullOrWhiteSpace(apiKey))
            {
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("university", "degraded", "Працює заглушка (BaseUrl/ApiKey не задано); доменів: " + domainsCount),
                    "University API: заглушка"));
            }
            var stopwatch = Stopwatch.StartNew();
            try
            {
                using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(5) };
                var response = await client.SendAsync(new HttpRequestMessage(HttpMethod.Head, baseUrl));
                stopwatch.Stop();
                var isReachable = (int)response.StatusCode < 500;
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("university", isReachable ? "ok" : "degraded",
                        $"HTTP {(int)response.StatusCode}; доменів: {domainsCount}", stopwatch.ElapsedMilliseconds),
                    "University API: перевірено"));
            }
            catch (Exception ex)
            {
                stopwatch.Stop();
                return Ok(ApiResponse<object>.SuccessResult(
                    TestResult("university", "degraded", $"Недоступний: {ex.Message}; доменів: {domainsCount}",
                        stopwatch.ElapsedMilliseconds),
                    "University API недоступний"));
            }
        }

        // Уніфікована форма результату тесту інтеграції
        private static object TestResult(string integration, string status, string message, long latencyMs = 0) =>
            new { integration, status, message, latencyMs };

        // Обчислення стану інтеграції: disabled — вимкнено, degraded — увімкнено без налаштувань, ok — готово
        private static string ResolveStatus(bool enabled, bool configured) =>
            !enabled ? "disabled" : (configured ? "ok" : "degraded");
    }
}
