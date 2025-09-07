using System.ComponentModel.DataAnnotations;

namespace WebApplication3.Dtos.Points
{
    
    
        public sealed record CreatePointWktDto(
            [param: Required, MinLength(6), MaxLength(4096)] string Wkt,
            [param: MaxLength(4096)] string? Name,
            [param: Required, RegularExpression("^(a|b)$")] string PointType
        );

        public sealed record UpdatePointWktDto(
            [param: Required, MinLength(6), MaxLength(4096)] string Wkt,
            [param: MaxLength(4096)] string? Name,
            [param: Required, RegularExpression("^(a|b)$")] string PointType
        );

    }

