using WebApplication3.Entity;

namespace WebApplication3.Services
{
    public interface IPointService
    {
        List<Point> GetAll();
        Point? GetById(int id);
        Point Add(string wkt, string? name);
        List<Point> AddRange(IEnumerable<(string Wkt, string? Name)> items);
        Point? Update(int id, string wkt, string? name);
        bool Delete(int id);
    }
}
