using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RestroMenu.Migrations
{
    /// <inheritdoc />
    public partial class OrderAcceptAndTakeSteps : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_KitchenStatus",
                table: "Orders");

            // Old steps were Preparing = 0, Ready = 1, Served = 2. New: New = 0, Preparing = 1, Ready = 2, Taken = 3, Served = 4.
            migrationBuilder.Sql("UPDATE [Orders] SET [KitchenStatus] = CASE [KitchenStatus] WHEN 2 THEN 4 WHEN 1 THEN 2 ELSE 1 END;");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_KitchenStatus",
                table: "Orders",
                sql: "[KitchenStatus] IN (0, 1, 2, 3, 4)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Orders_KitchenStatus",
                table: "Orders");

            migrationBuilder.Sql("UPDATE [Orders] SET [KitchenStatus] = CASE WHEN [KitchenStatus] >= 4 THEN 2 WHEN [KitchenStatus] >= 2 THEN 1 ELSE 0 END;");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Orders_KitchenStatus",
                table: "Orders",
                sql: "[KitchenStatus] IN (0, 1, 2)");
        }
    }
}
