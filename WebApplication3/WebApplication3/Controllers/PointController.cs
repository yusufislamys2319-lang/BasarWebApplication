using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using WebApplication3.Common;           // ApiResponse + ResponseExtensions
using WebApplication3.Dtos.Points;      // CreatePointWktDto, UpdatePointWktDto
using WebApplication3.Data;             // IUnitOfWork, IPointsRepository
using DbPoint = WebApplication3.Entity.Point;

namespace WebApplication3.Controllers
{
    [ApiController]
    [Route("api/[controller]/[action]")]
    public class PointController : ControllerBase
    {
        private readonly IUnitOfWork _uow;
        public PointController(IUnitOfWork uow) => _uow = uow;

        // GET api/point/getall
        [HttpGet]
        public async Task<ActionResult<ApiResponse<List<DbPoint>>>> GetAll()
        {
            var list = await _uow.Points.GetAllAsync();
            return this.OkResponse(list); // otomatik "Kayıtlar getirildi."
        }

        // GET api/point/getbyid/5
        [HttpGet("{id:int}")]
        public async Task<ActionResult<ApiResponse<DbPoint>>> GetById(int id)
        {
            var item = await _uow.Points.GetByIdAsync(id);
            if (item is null) return this.NotFoundResponse<DbPoint>(); // "Kayıt bulunamadı."
            return this.OkResponse(item);                               // "Kayıt getirildi."
        }

        // POST api/point/add
        [HttpPost]
        public async Task<ActionResult<ApiResponse<DbPoint>>> Add([FromBody] CreatePointWktDto dto)
        {
            if (!ModelState.IsValid) return this.FailResponse<DbPoint>(); // 400 "Geçersiz istek."

            try
            {
                var entity = new DbPoint { Wkt = dto.Wkt, Name = dto.Name };

                // ADO'da newId dolu gelir, EF'de genelde 0 (Id commit sonrası set edilir)
                var newId = await _uow.Points.AddAsync(entity);

                await _uow.CommitAsync(); // tek seferde onay

                // Hibrit uyum: EF ise entity.Id commit sonrası dolar; ADO ise newId zaten doludur
                entity.Id = newId != 0 ? newId : entity.Id;

                // 201 + Location header + "Kayıt oluşturuldu."
                return this.CreatedAtActionResponse(nameof(GetById), new { id = entity.Id }, entity);
            }
            catch
            {
                await _uow.RollbackAsync();
                throw;
            }
        }

        // POST api/point/addrange
        [HttpPost("AddRange")]
        public async Task<ActionResult<ApiResponse<List<DbPoint>>>> AddMany([FromBody] List<CreatePointWktDto> dtos)
        {
            if (dtos is null || dtos.Count == 0) return this.FailResponse<List<DbPoint>>(); // 400

            var created = new List<DbPoint>();
            try
            {
                foreach (var d in dtos)
                {
                    var e = new DbPoint { Wkt = d.Wkt, Name = d.Name };
                    var id = await _uow.Points.AddAsync(e);
                    // EF'de id commit sonrası dolacak; ADO'da id burada mevcut.
                    if (id != 0) e.Id = id;
                    created.Add(e);
                }

                await _uow.CommitAsync();

                // EF yolunda commit sonrası e.Id'ler dolmuş olur (tracked entity).
                return this.AddedManyResponse(created); // "Kayıtlar eklendi."
            }
            catch
            {
                await _uow.RollbackAsync();
                throw;
            }
        }

        // PUT api/point/update/5
        [HttpPut("{id:int}")]
        public async Task<ActionResult<ApiResponse<DbPoint>>> Update(int id, [FromBody] UpdatePointWktDto dto)
        {
            if (!ModelState.IsValid) return this.FailResponse<DbPoint>(); // 400

            var entity = new DbPoint { Id = id, Wkt = dto.Wkt, Name = dto.Name };
            try
            {
                var ok = await _uow.Points.UpdateAsync(entity);
                if (!ok) return this.NotFoundResponse<DbPoint>(); // 404

                await _uow.CommitAsync();
                return this.UpdatedResponse(entity);              // "Kayıt güncellendi."
            }
            catch
            {
                await _uow.RollbackAsync();
                throw;
            }
        }

        // DELETE api/point/delete/5
        [HttpDelete("{id:int}")]
        public async Task<ActionResult<ApiResponse<object>>> Delete(int id)
        {
            try
            {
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
    }
}
