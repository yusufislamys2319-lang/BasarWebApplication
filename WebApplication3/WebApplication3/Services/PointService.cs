using WebApplication3.Entity;
using System.Threading;
using DbPoint = WebApplication3.Entity.Point;
using NtsPoint = NetTopologySuite.Geometries.Point;


namespace WebApplication3.Services
{
    public class PointService : IPointService
    {
        private readonly List<DbPoint> _list = new();
        private readonly object _gate = new();
        private int _nextId = 0;

        public List<DbPoint> GetAll()
        {
            lock (_gate) return _list.ToList();
        }

        public DbPoint? GetById(int id)
        {
            lock (_gate) return _list.FirstOrDefault(x => x.Id == id);
        }

        public DbPoint Add(string wkt, string? name)
        {
            var p = new DbPoint
            {
                Id = Interlocked.Increment(ref _nextId),
                Wkt = Normalize(wkt),
                Name = name
            };
            lock (_gate) _list.Add(p);
            return p;
        }

        public List<DbPoint> AddRange(IEnumerable<(string Wkt, string? Name)> items)
        {
            var added = new List<DbPoint>();
            foreach (var (wkt, name) in items)
            {
                var p = new DbPoint
                {
                    Id = Interlocked.Increment(ref _nextId),
                    Wkt = Normalize(wkt),
                    Name = name
                };
                added.Add(p);
            }
            lock (_gate) _list.AddRange(added);
            return added;
        }

        public DbPoint? Update(int id, string wkt, string? name)
        {
            lock (_gate)
            {
                var item = _list.FirstOrDefault(x => x.Id == id);
                if (item is null) return null;
                item.Wkt = Normalize(wkt);
                item.Name = name;
                return item;
            }
        }

        public bool Delete(int id)
        {
            lock (_gate)
            {
                var item = _list.FirstOrDefault(x => x.Id == id);
                if (item is null) return false;
                _list.Remove(item);
                return true;
            }
        }

        private static string Normalize(string wkt) => wkt.Trim().Replace(',', '.');
    }
}
