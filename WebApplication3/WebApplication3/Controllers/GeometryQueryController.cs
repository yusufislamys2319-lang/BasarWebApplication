using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite;
using WebApplication3.Common;
using WebApplication3.Data;
using WebApplication3.Dtos.Common;
using WebApplication3.Dtos.Points;
using WebApplication3.Entity;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// Read-only endpoints for server-side pagination and global search.
    /// Leaves the existing GeometryController untouched.
    /// </summary>
    [ApiController]
    [Route("api/geometryquery/[action]")]
    public sealed class GeometryQueryController : ControllerBase
    {
        private readonly AppDbContext _ctx;
        private readonly NtsGeometryServices _nts = NtsGeometryServices.Instance;

        public GeometryQueryController(AppDbContext ctx)
        {
            _ctx = ctx;
        }

        /// <summary>
        /// Returns a paged list of geometries. Supports search on name or type.
        /// mode = "name" | "type"
        /// sort = "name" | "id" (default id)
        /// </summary>
        [HttpGet]
        public async Task<ActionResult<PagedResponse<PointViewDto>>> Paged(
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 15,
            [FromQuery] string? search = null,
            [FromQuery] string mode = "name",
            [FromQuery] string sort = "id")
        {
            if (page <= 0) page = 1;
            if (pageSize <= 0) pageSize = 15;
            if (pageSize > 200) pageSize = 200; // safety cap

            IQueryable<Point> q = _ctx.Points.AsNoTracking();

            string s = (search ?? string.Empty).Trim();
            if (!string.IsNullOrEmpty(s))
            {
                string sl = s.ToLower();
                if (string.Equals(mode, "type", StringComparison.OrdinalIgnoreCase))
                {
                    // naive type filter based on WKT prefix to keep it SQL-friendly
                    q = q.Where(p => p.Wkt.ToLower().StartsWith(sl));
                }
                else
                {
                    q = q.Where(p => p.Name != null && p.Name.ToLower().Contains(sl));
                }
            }

            // Sort
            if (string.Equals(sort, "name", StringComparison.OrdinalIgnoreCase))
            {
                q = q.OrderBy(p => p.Name).ThenBy(p => p.Id);
            }
            else
            {
                q = q.OrderBy(p => p.Id);
            }

            int total = await q.CountAsync();

            var pageItems = await q.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync();

            var gf = _nts.CreateGeometryFactory(srid: 4326);
            var dtos = pageItems.Select(p =>
            {
                var (type, normalized) = Geo.GetTypeAndNormalizedWkt(p.Wkt, gf);
                // keep DB WKT as-is in response to avoid accidental diffs in UI editing flows
                return new PointViewDto(p.Id, p.Wkt, p.Name, type, p.PointType ?? "a");
            }).ToList();

            var resp = new PagedResponse<PointViewDto>
            {
                Items = dtos,
                Page = page,
                PageSize = pageSize,
                Total = total
            };
            return Ok(resp);
        }

        /// <summary>
        /// Returns ALL geometries for map rendering (id, name, wkt, type).
        /// Minimal allocation; no pagination.
        /// </summary>
        [HttpGet]
        public async Task<ActionResult<IEnumerable<PointViewDto>>> AllForMap()
        {
            var gf = _nts.CreateGeometryFactory(srid: 4326);
            var items = await _ctx.Points.AsNoTracking().OrderBy(p => p.Id).ToListAsync();
            var dtos = items.Select(p =>
            {
                var (type, normalized) = Geo.GetTypeAndNormalizedWkt(p.Wkt, gf);
                return new PointViewDto(p.Id, normalized, p.Name, type, p.PointType ?? "a");
            }).ToList();

            return Ok(dtos);
        }
    }
}