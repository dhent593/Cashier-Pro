-- =============================================================================
-- CashierPro Multi-Branch POS & Inventory Schema
-- File: supabase/migrations/0001_schema.sql
-- =============================================================================

create extension if not exists "pgcrypto";

-- ---------- Sequences (bebas bentrok saat data dihapus) ----------
create sequence if not exists public.invoice_seq start 1;
create sequence if not exists public.po_seq start 1;
create sequence if not exists public.customer_seq start 1;
create sequence if not exists public.vendor_seq start 1;

-- ---------- Utility trigger updated_at ----------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- 1. Branches (Multi-Cabang) ----------
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  address text not null default '',
  phone text not null default '',
  invoice_prefix text not null unique default 'INV',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_branches_updated_at
  before update on public.branches
  for each row execute function public.handle_updated_at();

-- ---------- 2. Store Settings (Single Row) ----------
create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  store_name text not null default 'CashierPro Store',
  currency text not null default 'Rp' check (currency in ('Rp', '₹', '$')),
  default_tax_rate numeric(5,2) not null default 11.00 check (default_tax_rate >= 0 and default_tax_rate <= 100),
  default_paper_size text not null default '58mm' check (default_paper_size in ('58mm', '80mm')),
  receipt_footer text not null default 'Terima kasih atas kunjungan Anda!',
  logo_url text,
  updated_at timestamptz not null default now()
);

create trigger trg_store_settings_updated_at
  before update on public.store_settings
  for each row execute function public.handle_updated_at();

-- ---------- 3. Profiles (Karyawan & User, terhubung ke auth.users) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  full_name text not null,
  email text not null unique,
  role text not null check (role in ('owner', 'admin', 'kasir', 'gudang')),
  position text not null default '',
  phone text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_branch_id on public.profiles(branch_id);
create index if not exists idx_profiles_role on public.profiles(role);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- ---------- 4. Categories ----------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

-- ---------- 5. Products (Master Barang Global) ----------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  category_id uuid references public.categories(id) on delete set null,
  unit text not null default 'pcs',
  cost_price numeric(14,2) not null default 0 check (cost_price >= 0),
  selling_price numeric(14,2) not null default 0 check (selling_price >= 0),
  min_stock integer not null default 5 check (min_stock >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category_id on public.products(category_id);
create index if not exists idx_products_name on public.products(name);
create index if not exists idx_products_is_active on public.products(is_active);

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

-- ---------- 6. Branch Stocks (Stok Terpisah Per Cabang) ----------
create table if not exists public.branch_stocks (
  branch_id uuid not null references public.branches(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  stock integer not null default 0 check (stock >= 0),
  min_stock integer check (min_stock is null or min_stock >= 0),
  updated_at timestamptz not null default now(),
  primary key (branch_id, product_id)
);

create index if not exists idx_branch_stocks_product_id on public.branch_stocks(product_id);

create trigger trg_branch_stocks_updated_at
  before update on public.branch_stocks
  for each row execute function public.handle_updated_at();

-- ---------- 7. Customers ----------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('CUST-' || lpad(nextval('public.customer_seq')::text, 4, '0')),
  name text not null,
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- 8. Vendors / Suppliers ----------
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('VEND-' || lpad(nextval('public.vendor_seq')::text, 3, '0')),
  name text not null,
  contact_person text not null default '',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  created_at timestamptz not null default now()
);

-- ---------- 9. Sales Orders ----------
create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  invoice_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name_snapshot text not null default 'Walk-in Customer',
  cashier_id uuid references public.profiles(id) on delete set null,
  cashier_name_snapshot text not null default 'System',
  payment_method text not null check (payment_method in ('cash', 'transfer', 'qris')),
  sub_total numeric(14,2) not null default 0,
  discount_total numeric(14,2) not null default 0,
  tax_total numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  amount_paid numeric(14,2) not null default 0,
  change_amount numeric(14,2) not null default 0,
  total_profit numeric(14,2) not null default 0,
  status text not null default 'completed' check (status in ('completed', 'void')),
  void_reason text,
  voided_at timestamptz,
  voided_by uuid references public.profiles(id) on delete set null,
  is_manual_receipt boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_sales_orders_branch_date on public.sales_orders(branch_id, created_at desc);
create index if not exists idx_sales_orders_status on public.sales_orders(status);
create index if not exists idx_sales_orders_cashier on public.sales_orders(cashier_id);
create index if not exists idx_sales_orders_customer on public.sales_orders(customer_id);

-- ---------- 10. Sales Order Items ----------
create table if not exists public.sales_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.sales_orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  sku_snapshot text not null default '',
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  discount_per_unit numeric(14,2) not null default 0 check (discount_per_unit >= 0),
  qty integer not null check (qty > 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  line_total numeric(14,2) not null default 0
);

create index if not exists idx_sales_order_items_order_id on public.sales_order_items(order_id);
create index if not exists idx_sales_order_items_product_id on public.sales_order_items(product_id);

-- ---------- 11. Purchase Orders (Restock per Cabang) ----------
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  po_number text not null unique,
  vendor_id uuid references public.vendors(id) on delete set null,
  vendor_name_snapshot text not null default '',
  total_cost numeric(14,2) not null default 0,
  status text not null default 'pending' check (status in ('pending', 'received', 'cancelled')),
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  received_by uuid references public.profiles(id) on delete set null,
  received_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_purchase_orders_branch_date on public.purchase_orders(branch_id, created_at desc);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  po_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name_snapshot text not null,
  sku_snapshot text not null default '',
  qty integer not null check (qty > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  line_total numeric(14,2) not null default 0
);

create index if not exists idx_purchase_order_items_po_id on public.purchase_order_items(po_id);

-- ---------- 12. Stock Movements (Audit Trail Multi-Cabang) ----------
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  type text not null check (type in ('initial', 'sale', 'void_return', 'purchase', 'adjustment', 'transfer_in', 'transfer_out')),
  qty_change integer not null,
  stock_after integer not null,
  reference_id text,
  note text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_movements_branch_product on public.stock_movements(branch_id, product_id, created_at desc);

-- ---------- Storage Bucket Opsional untuk Foto Produk / Logo ----------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;
