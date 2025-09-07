using System.ComponentModel.DataAnnotations;

namespace WebApplication3.Dtos.Points
{
    /// <summary>
    /// Read DTO that also exposes geometry type (POINT/LINESTRING/POLYGON).
    /// </summary>
    public sealed record PointViewDto(
        int Id,
        [property: Required, MaxLength(4096)] string Wkt,
        [property: MaxLength(150)] string? Name,
        [property: Required] string Type,
        [property: Required, RegularExpression("^(a|b)$")] string PointType


        );
}
