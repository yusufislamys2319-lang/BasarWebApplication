namespace WebApplication3.Entity
{
    public class Point
    {
        public int Id { get; set; }
        public string Wkt { get; set; } = default!;
        public string? Name { get; set; }
        public string PointType { get; set; } = "a";

    }
}
