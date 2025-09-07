using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace WebApplication3.Data.Ef.Migrations
{
    /// <inheritdoc />
    public partial class AddPointType : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "point_type",
                schema: "public",
                table: "points",
                type: "character varying(1)",
                maxLength: 1,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddCheckConstraint(
                name: "ck_points_point_type",
                schema: "public",
                table: "points",
                sql: "point_type in ('a','b')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_points_point_type",
                schema: "public",
                table: "points");

            migrationBuilder.DropColumn(
                name: "point_type",
                schema: "public",
                table: "points");
        }
    }
}
