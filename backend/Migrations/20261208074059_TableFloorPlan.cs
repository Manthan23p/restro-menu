using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RestroMenu.Migrations
{
    /// <inheritdoc />
    public partial class TableFloorPlan : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "LayoutRotated",
                table: "RestaurantTables",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "LayoutX",
                table: "RestaurantTables",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LayoutY",
                table: "RestaurantTables",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LayoutRotated",
                table: "RestaurantTables");

            migrationBuilder.DropColumn(
                name: "LayoutX",
                table: "RestaurantTables");

            migrationBuilder.DropColumn(
                name: "LayoutY",
                table: "RestaurantTables");
        }
    }
}
