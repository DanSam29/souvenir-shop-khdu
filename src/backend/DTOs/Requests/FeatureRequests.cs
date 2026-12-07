using System.ComponentModel.DataAnnotations;

namespace KhduSouvenirShop.API.DTOs.Requests
{
    /// <summary>Запит на зміну стану прапорця функції (Feature Flag).</summary>
    public class UpdateFeatureFlagRequest
    {
        [Required]
        public bool Enabled { get; set; }
    }
}
