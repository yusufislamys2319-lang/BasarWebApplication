using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using WebApplication3.Entity;

namespace WebApplication3.Data
{
    public sealed class EfPointsRepository : IPointsRepository
    {
        private readonly AppDbContext _ctx;
        public EfPointsRepository(AppDbContext ctx) => _ctx = ctx;

        public async Task<int> AddAsync(Point entity)
        {
            await _ctx.Points.AddAsync(entity);
            await _ctx.SaveChangesAsync();
            return entity.Id;
        }

        public async Task<bool> DeleteAsync(int id)
        {
            var e = await _ctx.Points.FindAsync(id);
            if (e is null) return false;
            _ctx.Points.Remove(e);
            return true;
        }

        public Task<List<Point>> GetAllAsync() =>
            _ctx.Points.AsNoTracking().OrderBy(x => x.Id).ToListAsync();

        public Task<Point?> GetByIdAsync(int id) =>
            _ctx.Points.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);

        public async Task<bool> UpdateAsync(Point entity)
        {
            var exists = await _ctx.Points.AnyAsync(x => x.Id == entity.Id);
            if (!exists) return false;
            _ctx.Points.Update(entity);
            return true;
        }
    }
}
