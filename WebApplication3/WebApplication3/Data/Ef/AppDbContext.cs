using Microsoft.EntityFrameworkCore;
using WebApplication3.Entity;


namespace WebApplication3.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }
        public DbSet<Entity.Point> Points => Set<Entity.Point>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.HasDefaultSchema("public");
            modelBuilder.Entity<Entity.Point>(e =>
            {
                e.ToTable("points");
                e.HasKey(x => x.Id);
                e.Property(x => x.Id).HasColumnName("id");
                e.Property(x => x.Wkt).HasColumnName("wkt").HasMaxLength(4096).IsRequired();
                e.Property(x => x.Name).HasColumnName("name").HasMaxLength(150).IsRequired(false);
                e.Property(x => x.PointType).HasColumnName("point_type").HasMaxLength(1).IsRequired().HasDefaultValue("a"); 
                e.HasCheckConstraint("ck_points_point_type", "point_type in ('a','b')");

            });
        }
    }
}
