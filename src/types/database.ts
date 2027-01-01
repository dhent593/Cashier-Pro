export type UserRole = "owner" | "admin" | "kasir" | "gudang";
export type PaymentMethod = "cash" | "transfer" | "qris" | "tempo";
export type SettlementMethod = "cash" | "transfer" | "qris";
export type PaymentStatus = "paid" | "partial" | "unpaid";
export type OrderStatus = "completed" | "void";
export type POStatus = "pending" | "received" | "cancelled";
export type QuotationStatus = "draft" | "sent" | "approved" | "rejected" | "converted";
export type PayrollStatus = "draft" | "paid";
export type PayrollPaymentMethod = "transfer" | "cash";
export type PaperSize = "58mm" | "80mm";
export type ReceiptFormat = "58mm" | "80mm" | "a4";
export type CurrencySymbol = "Rp" | "₹" | "$";
export type RabSlot =
  | "camera_indoor"
  | "camera_outdoor"
  | "recorder_analog"
  | "recorder_ip"
  | "cable"
  | "hdd"
  | "install_service"
  | "addon_monitor"
  | "addon_conduit"
  | "addon_power"
  | "addon_connector"
  | "addon_rack"
  | "addon_other";
export type RabSystemType = "analog" | "ip" | "both";
export type RabQtyMode = "fixed" | "per_camera" | "per_conduit_3m" | "manual";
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
  slug?: string | null;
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
  show_in_catalog?: boolean;
  catalog_description?: string;
  hide_price?: boolean;
  created_at: string;
  updated_at: string;
  categories?: Pick<Category, "id" | "name" | "slug"> | null;
}

export interface CatalogPackageItem {
  id: string;
  package_id: string;
  product_id: string | null;
  item_name: string;
  qty: number;
  unit: string;
  note: string;
  sort_order: number;
}

export interface CatalogPackage {
  id: string;
  slug: string;
  category_id: string | null;
  name: string;
  badge: string;
  description: string;
  image_url: string | null;
  compare_price: number;
  package_price: number;
  hide_price: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  categories?: Pick<Category, "id" | "name" | "slug"> | null;
  catalog_package_items?: CatalogPackageItem[];
}

export interface RabItem {
  id: string;
  product_id: string | null;
  slot: RabSlot;
  system_type: RabSystemType;
  channel_capacity: number | null;
  storage_tb: number | null;
  custom_label: string;
  unit: string;
  manual_price: number;
  default_qty_mode: RabQtyMode;
  default_qty: number;
  note: string;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  products?: Pick<Product, "id" | "sku" | "name" | "unit" | "selling_price" | "hide_price" | "image_url" | "is_active"> | null;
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
  branches?: Pick<Branch, "id" | "code" | "name" | "address" | "phone"> | null;
  vendors?: Pick<Vendor, "id" | "code" | "name" | "contact_person" | "phone" | "email" | "address"> | null;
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

export interface Quotation {
  id: string;
  branch_id: string;
  quotation_number: string;
  customer_id: string | null;
  customer_name_snapshot: string;
  customer_phone_snapshot: string;
  customer_email_snapshot: string;
  customer_address_snapshot: string;
  subject: string;
  intro_text: string;
  valid_days: number;
  valid_until: string;
  sub_total: number;
  discount_total: number;
  tax_total: number;
  grand_total: number;
  status: QuotationStatus;
  converted_order_id: string | null;
  notes: string;
  terms: string;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  branches?: Pick<Branch, "id" | "code" | "name" | "address" | "phone"> | null;
  customers?: Pick<Customer, "id" | "code" | "name" | "phone" | "email" | "address"> | null;
  quotation_items?: QuotationItem[];
}

export interface QuotationItem {
  id: string;
  quotation_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  sku_snapshot: string;
  unit: string;
  unit_price: number;
  discount_per_unit: number;
  qty: number;
  tax_rate: number;
  line_total: number;
  sort_order: number;
}

export interface EmployeeSalaryConfig {
  profile_id: string;
  default_daily_rate: number;
  bank_account: string;
  updated_at: string;
}

export interface PayrollItem {
  id: string;
  payroll_id: string;
  project_name: string;
  days: number;
  daily_rate: number;
  line_total: number;
  notes: string;
  sort_order: number;
}

export interface PayrollRecord {
  id: string;
  payroll_number: string;
  branch_id: string | null;
  profile_id: string | null;
  employee_name_snapshot: string;
  employee_position_snapshot: string;
  employee_phone_snapshot: string;
  bank_account_snapshot: string;
  period_year: number;
  period_month: number;
  period_label: string;
  total_days: number;
  projects_total: number;
  bonus: number;
  deduction: number;
  net_salary: number;
  status: PayrollStatus;
  payment_method: PayrollPaymentMethod;
  paid_at: string | null;
  notes: string;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  branches?: Pick<Branch, "id" | "code" | "name" | "address" | "phone"> | null;
  payroll_items?: PayrollItem[];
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
