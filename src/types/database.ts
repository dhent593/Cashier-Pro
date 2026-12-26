export type UserRole = "owner" | "admin" | "kasir" | "gudang";
export type PaymentMethod = "cash" | "transfer" | "qris" | "tempo";
export type SettlementMethod = "cash" | "transfer" | "qris";
export type PaymentStatus = "paid" | "partial" | "unpaid";
export type OrderStatus = "completed" | "void";
export type POStatus = "pending" | "received" | "cancelled";
export type PaperSize = "58mm" | "80mm";
export type ReceiptFormat = "58mm" | "80mm" | "a4";
export type CurrencySymbol = "Rp" | "₹" | "$";
export type StockMovementType =
  | "initial"
  | "sale"
  | "void_return"
  | "purchase"
  | "adjustment"
  | "transfer_in"
  | "transfer_out";

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  invoice_prefix: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StoreSettings {
  id: number;
  store_name: string;
  currency: CurrencySymbol;
  default_tax_rate: number;
  default_paper_size: PaperSize;
  receipt_footer: string;
  bank_info?: string;
  logo_url: string | null;
  updated_at: string;
}

export interface Profile {
  id: string;
  branch_id: string | null;
  full_name: string;
  email: string;
  role: UserRole;
  position: string;
  phone: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  branches?: Pick<Branch, "id" | "code" | "name"> | null;
}

export interface Category {
  id: string;
  name: string;
  created_at: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category_id: string | null;
  unit: string;
  cost_price: number;
  selling_price: number;
  min_stock: number;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  categories?: Pick<Category, "id" | "name"> | null;
}

export interface ProductWithStock extends Product {
  stock: number;
  branch_min_stock: number;
}

export interface BranchStock {
  branch_id: string;
  product_id: string;
  stock: number;
  min_stock: number | null;
  updated_at: string;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  created_at: string;
}

export interface Vendor {
  id: string;
  code: string;
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  created_at: string;
}

export interface SalesOrder {
  id: string;
  branch_id: string;
  invoice_number: string;
  customer_id: string | null;
  customer_name_snapshot: string;
  cashier_id: string | null;
  cashier_name_snapshot: string;
  payment_method: PaymentMethod;
  payment_status?: PaymentStatus;
  due_days?: number | null;
  due_date?: string | null;
  paid_at?: string | null;
  sub_total: number;
  discount_total: number;
  tax_total: number;
  grand_total: number;
  amount_paid: number;
  change_amount: number;
  total_profit: number;
  status: OrderStatus;
  void_reason: string | null;
  voided_at: string | null;
  voided_by: string | null;
  is_manual_receipt: boolean;
  notes: string;
  created_at: string;
  branches?: Pick<Branch, "id" | "code" | "name" | "address" | "phone"> | null;
  customers?: Pick<Customer, "id" | "code" | "name" | "phone" | "email" | "address"> | null;
}

export interface OrderPayment {
  id: string;
  order_id: string;
  branch_id: string;
  amount: number;
  payment_method: SettlementMethod;
  note: string;
  received_by: string | null;
  received_by_name: string;
  paid_at: string;
}

export interface SalesOrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  sku_snapshot: string;
  unit_price: number;
  unit_cost: number;
  discount_per_unit: number;
  qty: number;
  tax_rate: number;
  line_total: number;
}

export interface PurchaseOrder {
  id: string;
  branch_id: string;
  po_number: string;
  vendor_id: string | null;
  vendor_name_snapshot: string;
  total_cost: number;
  status: POStatus;
  notes: string;
  created_by: string | null;
  received_by: string | null;
  received_at: string | null;
  created_at: string;
  branches?: Pick<Branch, "id" | "code" | "name"> | null;
  purchase_order_items?: PurchaseOrderItem[];
}

export interface PurchaseOrderItem {
  id: string;
  po_id: string;
  product_id: string;
  product_name_snapshot: string;
  sku_snapshot: string;
  qty: number;
  unit_cost: number;
  line_total: number;
}

export interface StockMovement {
  id: string;
  branch_id: string;
  product_id: string;
  type: StockMovementType;
  qty_change: number;
  stock_after: number;
  reference_id: string | null;
  note: string;
  created_by: string | null;
  created_at: string;
  products?: Pick<Product, "id" | "sku" | "name"> | null;
  profiles?: Pick<Profile, "id" | "full_name"> | null;
}
