using KhduSouvenirShop.API.Models.Common;
using KhduSouvenirShop.API.Repositories;
using KhduSouvenirShop.API.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace KhduSouvenirShop.API.Controllers
{
    /// <summary>
    /// Ключові показники (KPI) для головної сторінки адмін-панелі.
    /// Доступ: Manager, Administrator, SuperAdmin.
    /// </summary>
    [Route("api/admin/dashboard")]
    [ApiController]
    [Authorize(Roles = "Manager,Administrator,SuperAdmin")]
    public class DashboardController : ControllerBase
    {
        // Статуси, у яких замовлення очікує обробки (ще не відправлене й не завершене)
        private static readonly string[] PendingProcessingStatuses = { "Processing", "Paid" };

        private readonly IOrderRepository _orderRepository;
        private readonly IAnalyticsRepository _analyticsRepository;
        private readonly WarehouseService _warehouseService;

        public DashboardController(
            IOrderRepository orderRepository,
            IAnalyticsRepository analyticsRepository,
            WarehouseService warehouseService)
        {
            _orderRepository = orderRepository;
            _analyticsRepository = analyticsRepository;
            _warehouseService = warehouseService;
        }

        // GET: api/admin/dashboard/kpi — показники за поточний день
        [HttpGet("kpi")]
        [ProducesResponseType(typeof(ApiResponse<object>), StatusCodes.Status200OK)]
        public async Task<ActionResult> GetKpi()
        {
            var todayStart = DateTime.UtcNow.Date;

            // Усі замовлення, оформлені сьогодні (будь-який статус)
            var ordersToday = await _orderRepository.Query()
                .CountAsync(o => o.CreatedAt >= todayStart);

            // Виручка за сьогодні — лише оплачені (Paid/Shipped/Delivered), без вартості доставки
            var revenueToday = decimal.Round(
                await _analyticsRepository.GetTotalRevenueAsync(todayStart, null), 2);

            // Замовлення, що очікують обробки
            var pendingProcessing = await _orderRepository.Query()
                .CountAsync(o => PendingProcessingStatuses.Contains(o.Status));

            // Кількість товарів із низьким залишком (порогом із Warehouse:LowStockThreshold)
            var stock = await _warehouseService.GetStockSummaryAsync();
            var lowStockAlerts = stock.Count(s => s.LowStock);

            return Ok(ApiResponse<object>.SuccessResult(new
            {
                ordersToday,
                revenueToday,
                lowStockAlerts,
                pendingProcessing,
                lowStockThreshold = _warehouseService.LowStockThreshold
            }));
        }
    }
}
