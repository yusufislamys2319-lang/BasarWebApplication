using WebApplication3.Entity;

namespace WebApplication3.Services;

public class StaticPointService : IPointService
{
    private static readonly List<Point> _data = new()
    {
        
    };
    private static int NextId => _data.Count == 0 ? 1 : _data.Max(x => x.Id) + 1;

    public List<Point> GetAll() => _data.OrderBy(x => x.Id).ToList();
    public Point? GetById(int id) => _data.FirstOrDefault(x => x.Id == id);

    // ID dışarıdan alınmaz; içeride üretilir
    public Point Add(string wkt, string? name)
    {
        var p = new Point { Id = NextId, Wkt = wkt.Trim(), Name = name?.Trim() };
        _data.Add(p);
        return p;
    }

    public List<Point> AddRange(IEnumerable<(string Wkt, string? Name)> items)
        => items.Select(i => Add(i.Wkt, i.Name)).ToList();

    public Point? Update(int id, string wkt, string? name)
    {
        var p = GetById(id); if (p is null) return null;
        p.Wkt = wkt.Trim(); p.Name = name?.Trim(); return p;
    }
    public bool Delete(int id) => _data.RemoveAll(x => x.Id == id) > 0;
}
