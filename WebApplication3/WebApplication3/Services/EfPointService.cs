/*using Microsoft.EntityFrameworkCore;
using WebApplication3.Data;
using WebApplication3.Entity;

namespace WebApplication3.Services;

public class EfPointService : PointService
{
    private readonly AppDbContext _db;
    public EfPointService(AppDbContext db) => _db = db;

    public async Task<List<Point>> GetAllAsync() =>
        await _db.Points.AsNoTracking().OrderBy(p => p.Id).ToListAsync();

    public async Task<Point?> GetByIdAsync(int id) =>
        await _db.Points.FindAsync(id);

    public async Task<Point> AddAsync(string wkt, string name)
    {
        var e = new Point { Wkt = wkt, Name = name };
        _db.Points.Add(e);
        await _db.SaveChangesAsync();
        return e;
    }

    public async Task<bool> UpdateAsync(int id, string wkt, string name)
    {
        var e = await _db.Points.FindAsync(id);
        if (e is null) return false;
        e.Wkt = wkt; e.Name = name;
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> DeleteAsync(int id)
    {
        var e = await _db.Points.FindAsync(id);
        if (e is null) return false;
        _db.Points.Remove(e);
        await _db.SaveChangesAsync();
        return true;
    }
}       */
