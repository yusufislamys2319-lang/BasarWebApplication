using System.Threading.Tasks;
using Npgsql;

namespace WebApplication3.Data
{
    public sealed class AdoUnitOfWork : IUnitOfWork
    {
        private readonly NpgsqlConnection _conn;
        private readonly NpgsqlTransaction _tx;

        public IPointsRepository Points { get; }

        public AdoUnitOfWork(string connectionString)
        {
            _conn = new NpgsqlConnection(connectionString);
            _conn.Open();
            _tx = _conn.BeginTransaction();

            Points = new AdoPointsRepository(_conn, _tx);
        }

        public Task CommitAsync() => _tx.CommitAsync();
        public Task RollbackAsync() => _tx.RollbackAsync();

        public async ValueTask DisposeAsync()
        {
            await _tx.DisposeAsync();
            await _conn.DisposeAsync();
        }
    }
}
