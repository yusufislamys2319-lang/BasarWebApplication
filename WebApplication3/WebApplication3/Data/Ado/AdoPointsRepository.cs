using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Npgsql;
using WebApplication3.Entity;

namespace WebApplication3.Data
{
    public sealed class AdoPointsRepository : IPointsRepository
    {
        private readonly NpgsqlConnection _conn;
        private readonly NpgsqlTransaction _tx;

        public AdoPointsRepository(NpgsqlConnection conn, NpgsqlTransaction tx)
        {
            _conn = conn;
            _tx = tx;
        }

        private static string Norm(string s) =>
            (s ?? throw new ArgumentNullException(nameof(s))).Trim();

        public async Task<int> AddAsync(Point entity)
        {
            const string sql = @"INSERT INTO public.points (wkt, name)
                                 VALUES (@wkt, @name)
                                 RETURNING id;";
            await using var cmd = new NpgsqlCommand(sql, _conn, _tx);
            cmd.Parameters.AddWithValue("@wkt", Norm(entity.Wkt));
            cmd.Parameters.AddWithValue("@name", (object?)entity.Name ?? DBNull.Value);
            return Convert.ToInt32(await cmd.ExecuteScalarAsync());
        }

        public async Task<bool> DeleteAsync(int id)
        {
            const string sql = "DELETE FROM public.points WHERE id=@id;";
            await using var cmd = new NpgsqlCommand(sql, _conn, _tx);
            cmd.Parameters.AddWithValue("@id", id);
            return await cmd.ExecuteNonQueryAsync() > 0;
        }

        public async Task<List<Point>> GetAllAsync()
        {
            const string sql = "SELECT id, wkt, name FROM public.points ORDER BY id;";
            await using var cmd = new NpgsqlCommand(sql, _conn, _tx);
            await using var rd = await cmd.ExecuteReaderAsync();

            var list = new List<Point>();
            while (await rd.ReadAsync())
            {
                list.Add(new Point
                {
                    Id = rd.GetInt32(0),
                    Wkt = rd.GetString(1),
                    Name = rd.IsDBNull(2) ? null : rd.GetString(2)
                });
            }
            return list;
        }

        public async Task<Point?> GetByIdAsync(int id)
        {
            const string sql = "SELECT id, wkt, name FROM public.points WHERE id=@id;";
            await using var cmd = new NpgsqlCommand(sql, _conn, _tx);
            cmd.Parameters.AddWithValue("@id", id);

            await using var rd = await cmd.ExecuteReaderAsync();
            if (!await rd.ReadAsync()) return null;

            return new Point
            {
                Id = rd.GetInt32(0),
                Wkt = rd.GetString(1),
                Name = rd.IsDBNull(2) ? null : rd.GetString(2)
            };
        }

        public async Task<bool> UpdateAsync(Point entity)
        {
            const string sql = @"UPDATE public.points
                                 SET wkt=@wkt, name=@name
                                 WHERE id=@id;";
            await using var cmd = new NpgsqlCommand(sql, _conn, _tx);
            cmd.Parameters.AddWithValue("@id", entity.Id);
            cmd.Parameters.AddWithValue("@wkt", Norm(entity.Wkt));
            cmd.Parameters.AddWithValue("@name", (object?)entity.Name ?? DBNull.Value);
            return await cmd.ExecuteNonQueryAsync() > 0;
        }
    }
}
