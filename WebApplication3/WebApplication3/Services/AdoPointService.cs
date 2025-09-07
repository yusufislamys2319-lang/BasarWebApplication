/*using System;
using System.Collections.Generic;
using Npgsql;
using WebApplication3.Entity;
using DbPoint = WebApplication3.Entity.Point;
using NtsPoint = NetTopologySuite.Geometries.Point;


namespace WebApplication3.Services
{
    public class AdoPointService : IPointService
    {
        private readonly string _cs;

        public AdoPointService(IConfiguration cfg)
        {
            _cs = cfg.GetConnectionString("DefaultConnection")
                  ?? throw new InvalidOperationException(
                      "ConnectionStrings:DefaultConnection missing in appsettings.json");
        }

        private static string Norm(string s) =>
            (s ?? throw new ArgumentNullException(nameof(s))).Trim();

        public List<DbPoint> GetAll()
        {
            using var conn = new NpgsqlConnection(_cs);
            conn.Open();

            const string sql = "SELECT id, wkt, name FROM public.points ORDER BY id;";
            using var cmd = new NpgsqlCommand(sql, conn);
            using var rd = cmd.ExecuteReader();

            var list = new List<DbPoint>();
            while (rd.Read())
            {
                list.Add(new DbPoint
                {
                    Id = rd.GetInt32(0),
                    Wkt = rd.GetString(1),
                    Name = rd.IsDBNull(2) ? null : rd.GetString(2)
                });
            }
            return list;
        }

        public DbPoint? GetById(int id)
        {
            using var conn = new NpgsqlConnection(_cs);
            conn.Open();

            const string sql = "SELECT id, wkt, name FROM public.points WHERE id=@id;";
            using var cmd = new NpgsqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@id", id);

            using var rd = cmd.ExecuteReader();
            if (!rd.Read()) return null;

            return new DbPoint
            {
                Id = rd.GetInt32(0),
                Wkt = rd.GetString(1),
                Name = rd.IsDBNull(2) ? null : rd.GetString(2)
            };
        }

        public DbPoint Add(string wkt, string? name)
        {
            using var conn = new NpgsqlConnection(_cs);
            conn.Open();

            // SADECE wkt + name, RETURNING VALUES dışına
            const string sql = @"
                INSERT INTO public.points (wkt, name)
                VALUES (@wkt, @name)
                RETURNING id;
            ";

            using var cmd = new NpgsqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@wkt", Norm(wkt));
            cmd.Parameters.AddWithValue("@name", (object?)name?.Trim() ?? DBNull.Value);

            var newId = Convert.ToInt32(cmd.ExecuteScalar());
            return new Point { Id = newId, Wkt = wkt.Trim(), Name = name?.Trim() };
        }

        public List<DbPoint> AddRange(IEnumerable<(string Wkt, string? Name)> items)
        {
            using var conn = new NpgsqlConnection(_cs);
            conn.Open();
            using var tx = conn.BeginTransaction();

            const string sql = @"
                INSERT INTO public.points (wkt, name)
                VALUES (@wkt, @name)
                RETURNING id;
            ";

            using var cmd = new NpgsqlCommand(sql, conn, tx);
            var result = new List<DbPoint>();

            foreach (var (Wkt, Name) in items)
            {
                cmd.Parameters.Clear();
                cmd.Parameters.AddWithValue("@wkt", Norm(Wkt));
                cmd.Parameters.AddWithValue("@name", (object?)Name?.Trim() ?? DBNull.Value);

                var id = Convert.ToInt32(cmd.ExecuteScalar());
                result.Add(new Point { Id = id, Wkt = Wkt.Trim(), Name = Name?.Trim() });
            }

            tx.Commit();
            return result;
        }

        public DbPoint? Update(int id, string wkt, string? name)
        {
            using var conn = new NpgsqlConnection(_cs);
            conn.Open();

            // geom güncellemesi YOK
            const string sql = @"
                UPDATE public.points
                SET wkt=@wkt,
                    name=@name
                WHERE id=@id;
            ";

            using var cmd = new NpgsqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@wkt", Norm(wkt));
            cmd.Parameters.AddWithValue("@name", (object?)name?.Trim() ?? DBNull.Value);

            var rows = cmd.ExecuteNonQuery();
            return rows == 0 ? null : new Point { Id = id, Wkt = wkt.Trim(), Name = name?.Trim() };
        }

        public bool Delete(int id)
        {
            using var conn = new NpgsqlConnection(_cs);
            conn.Open();

            const string sql = "DELETE FROM public.points WHERE id=@id;";
            using var cmd = new NpgsqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@id", id);

            return cmd.ExecuteNonQuery() > 0;
        }
    }
}
