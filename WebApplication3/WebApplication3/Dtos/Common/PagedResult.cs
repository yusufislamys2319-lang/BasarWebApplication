namespace WebApplication3.Dtos.Common
{
    public sealed record PagedResult<T>(System.Collections.Generic.IReadOnlyList<T> Items, int Page, int PageSize, int Total);
}
