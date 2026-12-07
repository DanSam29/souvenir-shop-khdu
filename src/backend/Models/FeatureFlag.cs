using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace KhduSouvenirShop.API.Models
{
    /// <summary>
    /// Прапорець функції (Feature Flag): дозволяє вмикати/вимикати інтеграції та
    /// окремі можливості в рантаймі без деплою. Значення зберігається в БД і кешується в пам'яті.
    /// </summary>
    [Table("featureflags")]
    public class FeatureFlag
    {
        [Key]
        public int FeatureFlagId { get; set; }

        // Системна назва прапорця (Stripe, NovaPoshta, University, AnalyticsExport)
        [Required]
        [MaxLength(64)]
        public string Name { get; set; } = string.Empty;

        public bool IsEnabled { get; set; }

        // Час останньої зміни та автор (для аудиту перемикань)
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        public int? UpdatedBy { get; set; }
    }
}
