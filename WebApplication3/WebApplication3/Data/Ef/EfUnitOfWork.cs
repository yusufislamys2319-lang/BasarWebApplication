using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;

namespace WebApplication3.Data
{
    public sealed class EfUnitOfWork : IUnitOfWork
    {
        private readonly AppDbContext _ctx;
        public IPointsRepository Points { get; }

        public EfUnitOfWork(AppDbContext ctx, IPointsRepository points)
        {
            _ctx = ctx;
            Points = points;
        }

        public Task CommitAsync() => _ctx.SaveChangesAsync();

        public Task RollbackAsync()
        {
            foreach (var e in _ctx.ChangeTracker.Entries())
            {
                if (e.State == EntityState.Added ||
                    e.State == EntityState.Modified ||
                    e.State == EntityState.Deleted)
                    e.State = EntityState.Detached;
            }
            return Task.CompletedTask;
        }

        public ValueTask DisposeAsync() => _ctx.DisposeAsync();
    }
}
