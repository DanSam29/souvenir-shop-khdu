using System.Security.Claims;
using KhduSouvenirShop.API.DTOs.Requests;
using KhduSouvenirShop.API.Models.Common;
using KhduSouvenirShop.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace KhduSouvenirShop.API.Controllers
{
    /// <summary>
    /// Прапорці функцій (Feature Flags): публічне читання стану для фронтенду та
    /// керування в рантаймі без деплою. Дані беруться з <see cref="IFeatureService"/> (кешуються).
    /// </summary>
    [Route("api/[controller]")]
    [ApiController]
    public class FeaturesController : ControllerBase
    {
        private readonly IFeatureService _featureService;
        public FeaturesController(IFeatureService featureService)
        {
            _featureService = featureService;
        }

        // GET: api/Features/status — публічний стан інтеграцій для клієнта
        [HttpGet("status")]
        public async Task<ActionResult> GetPublicStatus()
        {
            var flags = await _featureService.GetAllAsync();
            var status = new
            {
                stripeEnabled = flags.GetValueOrDefault(FeatureFlags.Stripe),
                novaPoshtaEnabled = flags.GetValueOrDefault(FeatureFlags.NovaPoshta),
                universityEnabled = flags.GetValueOrDefault(FeatureFlags.University),
                analyticsExportEnabled = flags.GetValueOrDefault(FeatureFlags.AnalyticsExport)
            };
            return Ok(ApiResponse<object>.SuccessResult(status));
        }

        // GET: api/Features/admin — повний перелік прапорців для адмін-панелі (SuperAdmin)
        [HttpGet("admin")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<ActionResult> GetAdminFlags()
        {
            var flags = await _featureService.GetAllAsync();
            var result = flags
                .Select(f => new { name = f.Key, enabled = f.Value })
                .OrderBy(f => f.name)
                .ToList();
            return Ok(ApiResponse<object>.SuccessResult(result));
        }

        // PUT: api/Features/admin/{name} — зміна прапорця без деплою (SuperAdmin)
        [HttpPut("admin/{name}")]
        [Authorize(Roles = "SuperAdmin")]
        public async Task<ActionResult> UpdateFlag(string name, [FromBody] UpdateFeatureFlagRequest request)
        {
            if (!_featureService.IsKnown(name))
            {
                return NotFound(ApiResponse<object>.FailureResult($"Невідомий прапорець: {name}", "NotFound"));
            }
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            int? userId = int.TryParse(userIdClaim, out var uid) ? uid : null;
            await _featureService.SetAsync(name, request.Enabled, userId);
            return Ok(ApiResponse<object>.SuccessResult(new { name, enabled = request.Enabled }, "Прапорець оновлено"));
        }
    }
}
