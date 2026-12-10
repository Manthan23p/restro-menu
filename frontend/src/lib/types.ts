// Types mirroring the ASP.NET Core DTOs (enums are serialized as strings).

export type DietType = "NotApplicable" | "Veg" | "NonVeg" | "Egg";
export type BillStatus = "Open" | "Finalized" | "Closed" | "Voided";
export type PaymentStatus = "Unpaid" | "Paid";
export type PaymentMethod = "Cash" | "Card" | "Upi" | "Other";
export type OrderStatus = "Placed" | "Cancelled";
/** Kitchen progress of a placed order: the kitchen ticks Ready, then a waiter marks it Served. */
export type KitchenStatus = "New" | "Preparing" | "Ready" | "Taken" | "Served";
/** Who is signed in to the back office. */
export type Role = "Admin" | "Cashier" | "Kitchen" | "Waiter";
export type StaffRole = Exclude<Role, "Admin">;
export type TableStatus = "Available" | "Occupied" | "BillPending" | "BillClosed" | "Inactive";
export type DiscountType = "None" | "Percent" | "Amount";

export type ThemeKey = "modern-minimal" | "premium-dark" | "classic-restaurant" | "royal-heritage" | "coastal-breeze" | "rustic-cafe" | "plain-paper" | "chalkboard" | "ocean-block" | "sunny-poster";

export interface RestaurantInfo {
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  currencySymbol: string;
  taxPercent: number;
  taxLabel: string;
  themeKey: ThemeKey;
}

export interface PublicMenuItem {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  dietType: DietType;
  isAvailable: boolean;
}

export interface PublicMenuCategory {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  icon: string | null;
  items: PublicMenuItem[];
}

export interface PublicMenu {
  restaurant: RestaurantInfo;
  categories: PublicMenuCategory[];
}

/** The table a QR code belongs to. */
export interface PublicTable {
  tableNumber: number;
  name: string | null;
  isActive: boolean;
}

export interface OrderLine {
  menuItemId: number | null;
  itemName: string;
  dietType: DietType;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderConfirmation {
  orderReference: string;
  placedAt: string;
  tableNumber: number;
  tableName: string | null;
  subtotal: number;
  totalQuantity: number;
  items: OrderLine[];
  ordersOnBill: number;
  billRunningTotal: number;
  note: string | null;
}

export interface TableOrder {
  orderReference: string;
  status: OrderStatus;
  kitchenStatus: KitchenStatus;
  placedAt: string;
  subtotal: number;
  totalQuantity: number;
  note: string | null;
  items: OrderLine[];
}

/** Everything on a table's current bill (the customer's "My orders"). Bill fields are null when there is no bill. */
export interface TableOrders {
  tableNumber: number;
  tableName: string | null;
  billStatus: BillStatus | null;
  paymentStatus: PaymentStatus | null;
  billNumber: string | null;
  subtotal: number;
  grandTotal: number | null;
  orders: TableOrder[];
}

// ---------- Back office ----------

export interface Session {
  authenticated: boolean;
  role: Role;
  name: string;
  restaurantName: string;
  setupCompleted: boolean;
}

export interface StaffUser {
  id: number;
  name: string;
  role: StaffRole;
  isActive: boolean;
  /** Secret part of the user's sign-in link: /{accessToken}. */
  accessToken: string;
  lastLoginAt: string | null;
  createdAt: string;
}

/** An order card on the kitchen or waiter screen. */
export interface KitchenOrder {
  id: number;
  orderReference: string;
  tableNumber: number;
  tableName: string | null;
  kitchenStatus: KitchenStatus;
  placedAt: string;
  readyAt: string | null;
  note: string | null;
  totalQuantity: number;
  items: { itemName: string; dietType: DietType; quantity: number }[];
}

export interface Category {
  id: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  icon: string | null;
  displayOrder: number;
  isActive: boolean;
  itemCount: number;
  availableItemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MenuItem {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  dietType: DietType;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveBillSummary {
  id: number;
  billNumber: string | null;
  status: BillStatus;
  paymentStatus: PaymentStatus;
  openedAt: string;
  finalizedAt: string | null;
  lastOrderAt: string | null;
  orderCount: number;
  itemCount: number;
  subtotal: number;
  grandTotal: number;
}

export interface RestaurantTable {
  id: number;
  tableNumber: number;
  name: string | null;
  seats: number | null;
  isActive: boolean;
  status: TableStatus;
  /** Secret part of the table's QR code link: /t/{accessToken}. */
  accessToken: string;
  activeBill: ActiveBillSummary | null;
  createdAt: string;
  updatedAt: string;
  /** Place on the floor plan in quarter-blocks from the top-left; null while not placed. */
  layout: { x: number; y: number; rotated: boolean } | null;
}

export interface Order {
  id: number;
  orderReference: string;
  status: OrderStatus;
  kitchenStatus: KitchenStatus;
  placedAt: string;
  readyAt: string | null;
  servedAt: string | null;
  cancelledAt: string | null;
  subtotal: number;
  totalQuantity: number;
  note: string | null;
  billId: number;
  billNumber: string | null;
  billStatus: BillStatus;
  tableId: number;
  tableNumber: number;
  tableName: string | null;
  items: OrderLine[];
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BillLine {
  menuItemId: number | null;
  itemName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  orderCount: number;
}

export interface Bill {
  id: number;
  billNumber: string | null;
  tableId: number;
  tableNumber: number;
  tableName: string | null;
  status: BillStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  openedAt: string;
  finalizedAt: string | null;
  paidAt: string | null;
  closedAt: string | null;
  subtotal: number;
  discountPercent: number | null;
  discountAmount: number;
  taxPercent: number;
  taxLabel: string;
  taxAmount: number;
  grandTotal: number;
  isEstimate: boolean;
  version: string;
  lines: BillLine[];
  orders: Order[];
}

export interface ActiveBill {
  id: number;
  billNumber: string | null;
  tableId: number;
  tableNumber: number;
  tableName: string | null;
  status: BillStatus;
  paymentStatus: PaymentStatus;
  openedAt: string;
  finalizedAt: string | null;
  lastOrderAt: string | null;
  orderCount: number;
  itemCount: number;
  subtotal: number;
  grandTotal: number;
  isEstimate: boolean;
  /** Orders the kitchen hasn't marked ready; the bill can't be printed until this is 0. */
  preparingCount: number;
}

export interface BillHistory {
  id: number;
  billNumber: string | null;
  tableId: number;
  tableNumber: number;
  tableName: string | null;
  status: BillStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  openedAt: string;
  finalizedAt: string | null;
  closedAt: string | null;
  orderCount: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
}

export interface Receipt {
  restaurant: RestaurantInfo;
  taxRegistrationNumber: string | null;
  receiptFooter: string | null;
  bill: Bill;
}

export interface Settings {
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  currencySymbol: string;
  taxPercent: number;
  taxLabel: string;
  taxRegistrationNumber: string | null;
  receiptFooter: string | null;
  themeKey: ThemeKey;
  availableThemes: ThemeKey[];
  updatedAt: string;
}

export interface DayPoint {
  date: string;
  sales: number;
  bills: number;
  orders: number;
}

export interface TopItem {
  menuItemId: number | null;
  itemName: string;
  quantity: number;
  revenue: number;
}

export interface RecentOrder {
  id: number;
  orderReference: string;
  tableNumber: number;
  placedAt: string;
  subtotal: number;
  totalQuantity: number;
  status: OrderStatus;
}

export interface Dashboard {
  todaySales: number;
  todayBills: number;
  todayOrders: number;
  todayOrderValue: number;
  activeTables: number;
  openBillsAmount: number;
  pendingBills: number;
  pendingAmount: number;
  totalMenuItems: number;
  availableMenuItems: number;
  totalCategories: number;
  totalTables: number;
  last7Days: DayPoint[];
  topItems: TopItem[];
  recentOrders: RecentOrder[];
  currencySymbol: string;
}

export interface DailySalesRow {
  date: string;
  bills: number;
  orders: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

export interface DailySalesReport {
  from: string;
  to: string;
  days: DailySalesRow[];
  totalBills: number;
  totalOrders: number;
  totalSales: number;
  averageBill: number;
}

export interface MonthlyRow {
  month: number;
  name: string;
  bills: number;
  orders: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

export interface MonthlySummary {
  year: number;
  months: MonthlyRow[];
  totalBills: number;
  totalOrders: number;
  totalSales: number;
}

export interface TableSummaryRow {
  tableId: number;
  tableNumber: number;
  tableName: string | null;
  bills: number;
  total: number;
  lastBillAt: string | null;
}

export interface TableHistoryReport {
  from: string;
  to: string;
  tables: TableSummaryRow[];
  bills: BillHistory[];
}
