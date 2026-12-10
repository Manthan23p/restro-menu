using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RestroMenu.Migrations
{
    /// <inheritdoc />
    public partial class TableQrCodesAndStaff : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Table QR tokens. Tables that already exist each get their own random token (32 hex characters from
            // SQL Server's cryptographic RNG), one row at a time so no two tables share a value; then the column
            // becomes required. New tokens are created by the app.
            migrationBuilder.AddColumn<string>(
                name: "AccessToken",
                table: "RestaurantTables",
                type: "varchar(32)",
                unicode: false,
                maxLength: 32,
                nullable: true,
                collation: "Latin1_General_100_BIN2");

            migrationBuilder.Sql("""
                DECLARE @id int = (SELECT MIN([Id]) FROM [RestaurantTables] WHERE [AccessToken] IS NULL);
                WHILE @id IS NOT NULL
                BEGIN
                    UPDATE [RestaurantTables] SET [AccessToken] = CONVERT(varchar(32), CRYPT_GEN_RANDOM(16), 2) WHERE [Id] = @id;
                    SET @id = (SELECT MIN([Id]) FROM [RestaurantTables] WHERE [AccessToken] IS NULL);
                END
                """);

            migrationBuilder.AlterColumn<string>(
                name: "AccessToken",
                table: "RestaurantTables",
                type: "varchar(32)",
                unicode: false,
                maxLength: 32,
                nullable: false,
                collation: "Latin1_General_100_BIN2",
                oldClrType: typeof(string),
                oldType: "varchar(32)",
                oldUnicode: false,
                oldMaxLength: 32,
                oldNullable: true,
                oldCollation: "Latin1_General_100_BIN2");

            migrationBuilder.AddColumn<int>(
                name: "KitchenStatus",
                table: "Orders",
                type: "int",
                nullable: false,
                defaultValue: 0);

            // Orders placed before the kitchen screen existed are treated as served, so they never show up on the
            // kitchen or waiter screens and never block printing a bill.
            migrationBuilder.Sql("UPDATE [Orders] SET [KitchenStatus] = 2;");

            migrationBuilder.AddColumn<DateTime>(
                name: "ReadyAt",
                table: "Orders",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ServedAt",
                table: "Orders",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "StaffUsers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Role = table.Column<int>(type: "int", nullable: false),
                    AccessToken = table.Column<string>(type: "varchar(32)", unicode: false, maxLength: 32, nullable: false, collation: "Latin1_General_100_BIN2"),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    LastLoginAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_StaffUsers", x => x.Id);
                    table.CheckConstraint("CK_StaffUsers_Role", "[Role] IN (1, 2, 3)");
                });

            migrationBuilder.CreateIndex(
                name: "IX_RestaurantTables_AccessToken",
                table: "RestaurantTables",
                column: "AccessToken",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Orders_Status_KitchenStatus",
                table: "Orders",
                columns: new[] { "Status", "KitchenStatus" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_KitchenStatus",
                table: "Orders",
                sql: "[KitchenStatus] IN (0, 1, 2)");

            migrationBuilder.CreateIndex(
                name: "IX_StaffUsers_AccessToken",
                table: "StaffUsers",
                column: "AccessToken",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "StaffUsers");

            migrationBuilder.DropIndex(
                name: "IX_RestaurantTables_AccessToken",
                table: "RestaurantTables");

            migrationBuilder.DropIndex(
                name: "IX_Orders_Status_KitchenStatus",
                table: "Orders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_KitchenStatus",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "AccessToken",
                table: "RestaurantTables");

            migrationBuilder.DropColumn(
                name: "KitchenStatus",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ReadyAt",
                table: "Orders");

            migrationBuilder.DropColumn(
                name: "ServedAt",
                table: "Orders");
        }
    }
}
