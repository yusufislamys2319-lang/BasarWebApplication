using Microsoft.EntityFrameworkCore;           // EF kullanacaksan gerekli
using WebApplication3.Data;                   // IUnitOfWork, Ado/Ef UoW & Repo

var builder = WebApplication.CreateBuilder(args);

// --- ADO ↔ EF seçimi
var provider = (builder.Configuration["DataProvider"] ?? "ado").ToLowerInvariant();
var cs = builder.Configuration.GetConnectionString("DefaultConnection")!;

if (provider == "ef")
{
    builder.Services.AddDbContext<AppDbContext>(opt =>
        opt.UseNpgsql(cs /*, npg => npg.UseNetTopologySuite()*/));

    builder.Services.AddScoped<IPointsRepository, EfPointsRepository>();
    builder.Services.AddScoped<IUnitOfWork, EfUnitOfWork>();
}
else // ADO varsayılan
{
    builder.Services.AddScoped<IUnitOfWork>(sp => new AdoUnitOfWork(cs));
    builder.Services.AddScoped<IPointsRepository>(sp =>
        sp.GetRequiredService<IUnitOfWork>().Points);
}

// eski kayıtları SİL → bunlar artık gereksiz ve CS0246’a sebep oluyor
// builder.Services.AddScoped<IPointService, PointService>();  // SİL
// builder.Services.AddSingleton<StaticPointService>();        // SİL

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddRazorPages();







var app = builder.Build();
app.UseSwagger();
app.UseSwaggerUI();
app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();


app.UseHttpsRedirection();
app.UseStaticFiles();
app.UseRouting();
app.UseAuthorization();
app.MapControllers();
app.MapRazorPages();
app.Run();
