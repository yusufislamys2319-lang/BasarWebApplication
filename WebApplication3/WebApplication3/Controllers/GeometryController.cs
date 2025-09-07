using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using NetTopologySuite;
using WebApplication3.Common;
using WebApplication3.Data;
using WebApplication3.Dtos.Points;
using DbPoint = WebApplication3.Entity.Point;

namespace WebApplication3.Controllers
{
    [ApiController]
    [Route("api/geometry/[action]")]
    public class GeometryController : ControllerBase
    {
        private readonly IUnitOfWork _uow;
        private readonly NtsGeometryServices _nts = NtsGeometryServices.Instance;

        public GeometryController(IUnitOfWork uow) => _uow = uow;

        private static PointViewDto ToView(DbPoint p)
        {
            // Derive type from WKT on the fly
            var gf = NtsGeometryServices.Instance.CreateGeometryFactory(srid: 4326);
            var (type, normalized) = Geo.GetTypeAndNormalizedWkt(p.Wkt, gf);
            return new PointViewDto(p.Id, normalized, p.Name, type, p.PointType);
        }

        [HttpGet("List")]
        public async Task<IActionResult> List()
        {
            var items = await _uow.Points.GetAllAsync();

            var gf = _nts.CreateGeometryFactory(4326);
            var result = items.Select(p =>
            {
                var (type, _) = Geo.GetTypeAndNormalizedWkt(p.Wkt, gf);
                return new PointViewDto(p.Id, p.Wkt, p.Name, type, p.PointType);
            });

            return Ok(result);
        }



        [HttpGet("{id:int}")]
        public async Task<ActionResult<PointViewDto>> Get(int id)
        {
            var found = await _uow.Points.GetByIdAsync(id);
            if (found is null) return NotFound();
            return Ok(ToView(found));
        }

        [HttpPost]
        public async Task<ActionResult<PointViewDto>> CreateWkt([FromBody] CreatePointWktDto d)
        {
            try
            {
                var gf = _nts.CreateGeometryFactory(srid: 4326);
                var (type, normalized) = Geo.GetTypeAndNormalizedWkt(d.Wkt, gf);

                var e = new DbPoint { Wkt = normalized, Name = d.Name, PointType = d.PointType };


                // EF repo: AddAsync -> SaveChanges içeriyor olabilir; ADO repo: transaction ister.
                var id = await _uow.Points.AddAsync(e);


                // Her iki sağlayıcı için de güvenli: commit et
                await _uow.CommitAsync();

                // EF'de AddAsync 0 dönerse (bazı varyantlarda) entity.Id dolmuş olur
                if (id == 0) id = e.Id;

                var created = new PointViewDto(id, normalized, d.Name, type, d.PointType);
                return CreatedAtAction(nameof(Get), new { id }, created);
            }
            catch
            {
                await _uow.RollbackAsync();
                throw;
            }
        }

        [HttpDelete("{type}/{id:int}")]
        public async Task<ActionResult<ApiResponse<object>>> Delete(string type, int id)
        {
            try
            {
                // Şimdilik tüm geometriler aynı tabloda (points) tutuluyor.
                // 'type' parametresi yalnızca route uyumu için alınıyor.
                var ok = await _uow.Points.DeleteAsync(id);
                if (!ok) return this.NotFoundResponse<object>(); // 404

                await _uow.CommitAsync();
                return this.DeletedResponse();                   // "Kayıt silindi."
            }
            catch
            {
                await _uow.RollbackAsync();
                throw;
            }
        }








        [HttpPut("{id:int}")]
        public async Task<ActionResult<PointViewDto>> UpdateWkt(int id, [FromBody] UpdatePointWktDto d)
        {
            try
            {
                var gf = _nts.CreateGeometryFactory(srid: 4326);
                var (type, normalized) = Geo.GetTypeAndNormalizedWkt(d.Wkt, gf);

                var existing = await _uow.Points.GetByIdAsync(id);
                if (existing is null) return NotFound();

                existing.Wkt = normalized;
                existing.Name = d.Name;
                existing.PointType = d.PointType;

                var ok = await _uow.Points.UpdateAsync(existing);
                if (!ok) return NotFound();

                await _uow.CommitAsync(); // <<< ÖNEMLİ

                var updated = new PointViewDto(id, normalized, d.Name, type, existing.PointType);
                return Ok(updated);
            }
            catch
            {
                await _uow.RollbackAsync();
                throw;
            }

        }

        // Ek uyumluluk: /api/geometry/Delete/{id}
        [HttpDelete("Delete/{id:int}")]
        public async Task<ActionResult<ApiResponse<object>>> DeleteByIdOnly(int id)
        {
            try
            {
                var ok = await _uow.Points.DeleteAsync(id);
                if (!ok) return this.NotFoundResponse<object>();
                await _uow.CommitAsync();
                return this.DeletedResponse();
            }
            catch
            {
                await _uow.RollbackAsync();
                throw;
            }
        }

    }
}