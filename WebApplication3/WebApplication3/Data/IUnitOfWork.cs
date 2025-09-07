using System;
using System.Threading.Tasks;

namespace WebApplication3.Data
{
    public interface IUnitOfWork : IAsyncDisposable
    {
        IPointsRepository Points { get; }
        Task CommitAsync();
        Task RollbackAsync();
    }
}
