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

-- =============================================================================
-- CashierPro Atomic RPC Functions & Auth Helpers
-- File: supabase/migrations/0002_rpc_functions.sql
-- =============================================================================

-- ---------- Auth helper functions (SECURITY DEFINER agar bebas rekursi RLS) ----------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.current_user_branch_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select branch_id from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.current_user_is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_active from public.profiles where id = auth.uid()), false);
$$;

-- Helper: cek apakah user boleh mengakses branch tertentu
create or replace function public.can_access_branch(target_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.current_user_is_active()
    and (
      public.current_user_role() = 'owner'
      or public.current_user_branch_id() = target_branch_id
    );
$$;

-- ---------- Generate nomor invoice / PO unik per cabang ----------
create or replace function public.next_invoice_number(p_branch_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_seq bigint;
begin
  select invoice_prefix into v_prefix from public.branches where id = p_branch_id;
  if v_prefix is null then
    v_prefix := 'INV';
  end if;
  v_seq := nextval('public.invoice_seq');
  return v_prefix || '-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

create or replace function public.next_po_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
begin
  v_seq := nextval('public.po_seq');
  return 'PO-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- ---------- RPC 1: create_sales_order (Transaksi POS / Nota Manual Atomik) ----------
-- p_items JSONB format:
-- [
--   { "product_id": "uuid"|null, "name": "optional for manual", "sku": "", "unit_price": 0, "discount_per_unit": 0, "qty": 1, "tax_rate": 11 }
-- ]
create or replace function public.create_sales_order(
  p_branch_id uuid,
  p_customer_id uuid,
  p_payment_method text,
  p_amount_paid numeric,
  p_items jsonb,
  p_notes text default '',
  p_is_manual_receipt boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_cashier_name text;
  v_customer_name text := 'Walk-in Customer';
  v_invoice_number text;
  v_order_id uuid;
  v_item jsonb;
  v_prod record;
  v_stock integer;
  v_new_stock integer;
  v_product_id uuid;
  v_qty integer;
  v_unit_price numeric(14,2);
  v_unit_cost numeric(14,2);
  v_discount numeric(14,2);
  v_tax_rate numeric(5,2);
  v_name text;
  v_sku text;
  v_line_base numeric(14,2);
  v_line_tax numeric(14,2);
  v_line_disc numeric(14,2);
  v_line_total numeric(14,2);
  v_sub_total numeric(14,2) := 0;
  v_discount_total numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_grand_total numeric(14,2) := 0;
  v_total_profit numeric(14,2) := 0;
  v_change numeric(14,2) := 0;
begin
  if v_user_id is null then
    raise exception 'Unauthorized: silakan login terlebih dahulu.';
  end if;

  select role, full_name into v_role, v_cashier_name
  from public.profiles
  where id = v_user_id and is_active = true;

  if v_role is null or v_role not in ('owner', 'admin', 'kasir') then
    raise exception 'Forbidden: role Anda tidak memiliki izin membuat transaksi.';
  end if;

  if not public.can_access_branch(p_branch_id) then
    raise exception 'Forbidden: Anda tidak memiliki akses ke cabang ini.';
  end if;

  if p_payment_method not in ('cash', 'transfer', 'qris') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang belanja kosong.';
  end if;

  if p_customer_id is not null then
    select name into v_customer_name from public.customers where id = p_customer_id;
    if v_customer_name is null then
      v_customer_name := 'Walk-in Customer';
    end if;
  end if;

  v_invoice_number := public.next_invoice_number(p_branch_id);

  insert into public.sales_orders (
    branch_id, invoice_number, customer_id, customer_name_snapshot,
    cashier_id, cashier_name_snapshot, payment_method, status,
    is_manual_receipt, notes
  ) values (
    p_branch_id, v_invoice_number, p_customer_id, v_customer_name,
    v_user_id, v_cashier_name, p_payment_method, 'completed',
    coalesce(p_is_manual_receipt, false), coalesce(p_notes, '')
  )
  returning id into v_order_id;

  -- Proses setiap item
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_qty <= 0 then
      raise exception 'Jumlah (qty) item harus lebih dari 0.';
    end if;

    v_discount := greatest(0, coalesce((v_item->>'discount_per_unit')::numeric, 0));
    v_tax_rate := least(100, greatest(0, coalesce((v_item->>'tax_rate')::numeric, 0)));

    if (v_item->>'product_id') is not null and (v_item->>'product_id') <> '' then
      v_product_id := (v_item->>'product_id')::uuid;

      select id, sku, name, cost_price, selling_price, is_active
        into v_prod
      from public.products
      where id = v_product_id;

      if v_prod.id is null or v_prod.is_active = false then
        raise exception 'Produk tidak ditemukan atau sudah dinonaktifkan.';
      end if;

      -- Row lock pada stok cabang agar bebas race condition
      select stock into v_stock
      from public.branch_stocks
      where branch_id = p_branch_id and product_id = v_product_id
      for update;

      if v_stock is null or v_stock < v_qty then
        raise exception 'Stok tidak mencukupi untuk produk "%" (tersedia: %).', v_prod.name, coalesce(v_stock, 0);
      end if;

      v_new_stock := v_stock - v_qty;
      update public.branch_stocks
      set stock = v_new_stock
      where branch_id = p_branch_id and product_id = v_product_id;

      -- Gunakan harga asli dari database (anti manipulasi dari client)
      v_unit_price := v_prod.selling_price;
      v_unit_cost := v_prod.cost_price;
      v_name := v_prod.name;
      v_sku := v_prod.sku;

      insert into public.stock_movements (
        branch_id, product_id, type, qty_change, stock_after,
        reference_id, note, created_by
      ) values (
        p_branch_id, v_product_id, 'sale', -v_qty, v_new_stock,
        v_invoice_number, 'Penjualan kasir ' || v_invoice_number, v_user_id
      );
    else
      -- Item manual (hanya untuk mode buat nota manual)
      if not coalesce(p_is_manual_receipt, false) then
        raise exception 'Item tanpa produk hanya diperbolehkan pada fitur Buat Nota Manual.';
      end if;
      v_product_id := null;
      v_name := trim(coalesce(v_item->>'name', 'Item Manual'));
      v_sku := trim(coalesce(v_item->>'sku', 'MANUAL'));
      v_unit_price := greatest(0, coalesce((v_item->>'unit_price')::numeric, 0));
      v_unit_cost := 0;
    end if;

    v_discount := least(v_discount, v_unit_price);
    v_line_disc := v_discount * v_qty;
    v_line_base := (v_unit_price - v_discount) * v_qty;
    v_line_tax := round(v_line_base * (v_tax_rate / 100.0), 2);
    v_line_total := v_line_base + v_line_tax;

    insert into public.sales_order_items (
      order_id, product_id, product_name_snapshot, sku_snapshot,
      unit_price, unit_cost, discount_per_unit, qty, tax_rate, line_total
    ) values (
      v_order_id, v_product_id, v_name, v_sku,
      v_unit_price, v_unit_cost, v_discount, v_qty, v_tax_rate, v_line_total
    );

    v_sub_total := v_sub_total + v_line_base;
    v_discount_total := v_discount_total + v_line_disc;
    v_tax_total := v_tax_total + v_line_tax;
    v_grand_total := v_grand_total + v_line_total;
    if v_product_id is not null then
      v_total_profit := v_total_profit + ((v_unit_price - v_discount - v_unit_cost) * v_qty);
    end if;
  end loop;

  if p_amount_paid < v_grand_total then
    raise exception 'Nominal bayar (%) kurang dari total tagihan (%).', p_amount_paid, v_grand_total;
  end if;

  v_change := greatest(0, p_amount_paid - v_grand_total);

  update public.sales_orders
  set sub_total = v_sub_total,
      discount_total = v_discount_total,
      tax_total = v_tax_total,
      grand_total = v_grand_total,
      amount_paid = p_amount_paid,
      change_amount = v_change,
      total_profit = v_total_profit
  where id = v_order_id;

  return jsonb_build_object(
    'id', v_order_id,
    'invoice_number', v_invoice_number,
    'grand_total', v_grand_total,
    'change_amount', v_change
  );
end;
$$;

-- ---------- RPC 2: void_sales_order (Batalkan transaksi & kembalikan stok) ----------
create or replace function public.void_sales_order(
  p_order_id uuid,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_order record;
  v_item record;
  v_stock integer;
  v_new_stock integer;
begin
  if v_user_id is null then
    raise exception 'Unauthorized.';
  end if;

  v_role := public.current_user_role();
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'Forbidden: hanya Owner/Admin yang dapat membatalkan transaksi.';
  end if;

  select * into v_order from public.sales_orders where id = p_order_id for update;
  if v_order.id is null then
    raise exception 'Transaksi tidak ditemukan.';
  end if;

  if not public.can_access_branch(v_order.branch_id) then
    raise exception 'Forbidden: transaksi berada di cabang lain.';
  end if;

  if v_order.status = 'void' then
    raise exception 'Transaksi sudah dibatalkan sebelumnya.';
  end if;

  update public.sales_orders
  set status = 'void',
      void_reason = coalesce(nullif(trim(p_reason), ''), 'Dibatalkan oleh ' || v_role),
      voided_at = now(),
      voided_by = v_user_id
  where id = p_order_id;

  for v_item in select * from public.sales_order_items where order_id = p_order_id and product_id is not null
  loop
    insert into public.branch_stocks (branch_id, product_id, stock)
    values (v_order.branch_id, v_item.product_id, 0)
    on conflict (branch_id, product_id) do nothing;

    select stock into v_stock
    from public.branch_stocks
    where branch_id = v_order.branch_id and product_id = v_item.product_id
    for update;

    v_new_stock := v_stock + v_item.qty;
    update public.branch_stocks
    set stock = v_new_stock
    where branch_id = v_order.branch_id and product_id = v_item.product_id;

    insert into public.stock_movements (
      branch_id, product_id, type, qty_change, stock_after,
      reference_id, note, created_by
    ) values (
      v_order.branch_id, v_item.product_id, 'void_return', v_item.qty, v_new_stock,
      v_order.invoice_number, 'Retur void ' || v_order.invoice_number, v_user_id
    );
  end loop;
end;
$$;

-- ---------- RPC 3: receive_purchase_order (Terima PO & tambah stok cabang) ----------
create or replace function public.receive_purchase_order(p_po_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_po record;
  v_item record;
  v_stock integer;
  v_new_stock integer;
begin
  if v_user_id is null then
    raise exception 'Unauthorized.';
  end if;

  v_role := public.current_user_role();
  if v_role is null or v_role not in ('owner', 'admin', 'gudang') then
    raise exception 'Forbidden: tidak memiliki izin menerima PO.';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if v_po.id is null then
    raise exception 'Purchase Order tidak ditemukan.';
  end if;

  if not public.can_access_branch(v_po.branch_id) then
    raise exception 'Forbidden: PO berada di cabang lain.';
  end if;

  if v_po.status <> 'pending' then
    raise exception 'PO sudah diproses (%).', v_po.status;
  end if;

  update public.purchase_orders
  set status = 'received',
      received_by = v_user_id,
      received_at = now()
  where id = p_po_id;

  for v_item in select * from public.purchase_order_items where po_id = p_po_id
  loop
    insert into public.branch_stocks (branch_id, product_id, stock)
    values (v_po.branch_id, v_item.product_id, 0)
    on conflict (branch_id, product_id) do nothing;

    select stock into v_stock
    from public.branch_stocks
    where branch_id = v_po.branch_id and product_id = v_item.product_id
    for update;

    v_new_stock := v_stock + v_item.qty;
    update public.branch_stocks
    set stock = v_new_stock
    where branch_id = v_po.branch_id and product_id = v_item.product_id;

    insert into public.stock_movements (
      branch_id, product_id, type, qty_change, stock_after,
      reference_id, note, created_by
    ) values (
      v_po.branch_id, v_item.product_id, 'purchase', v_item.qty, v_new_stock,
      v_po.po_number, 'Restock PO ' || v_po.po_number, v_user_id
    );
  end loop;
end;
$$;

-- ---------- RPC 4: adjust_branch_stock (Penyesuaian stok + audit trail) ----------
create or replace function public.adjust_branch_stock(
  p_branch_id uuid,
  p_product_id uuid,
  p_qty_change integer,
  p_note text default ''
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_stock integer;
  v_new_stock integer;
begin
  if v_user_id is null then
    raise exception 'Unauthorized.';
  end if;

  v_role := public.current_user_role();
  if v_role is null or v_role not in ('owner', 'admin', 'gudang') then
    raise exception 'Forbidden: tidak memiliki izin mengubah stok.';
  end if;

  if not public.can_access_branch(p_branch_id) then
    raise exception 'Forbidden: tidak memiliki akses ke cabang ini.';
  end if;

  insert into public.branch_stocks (branch_id, product_id, stock)
  values (p_branch_id, p_product_id, 0)
  on conflict (branch_id, product_id) do nothing;

  select stock into v_stock
  from public.branch_stocks
  where branch_id = p_branch_id and product_id = p_product_id
  for update;

  v_new_stock := v_stock + p_qty_change;
  if v_new_stock < 0 then
    raise exception 'Stok akhir tidak boleh negatif (stok saat ini: %).', v_stock;
  end if;

  update public.branch_stocks
  set stock = v_new_stock
  where branch_id = p_branch_id and product_id = p_product_id;

  insert into public.stock_movements (
    branch_id, product_id, type, qty_change, stock_after,
    reference_id, note, created_by
  ) values (
    p_branch_id, p_product_id, 'adjustment', p_qty_change, v_new_stock,
    'ADJ', coalesce(nullif(trim(p_note), ''), 'Penyesuaian stok manual'), v_user_id
  );

  return v_new_stock;
end;
$$;

-- =============================================================================
-- CashierPro Row Level Security (RLS) Policies
-- File: supabase/migrations/0003_rls_policies.sql
-- =============================================================================

-- Enable RLS pada semua tabel
alter table public.branches enable row level security;
alter table public.store_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.branch_stocks enable row level security;
alter table public.customers enable row level security;
alter table public.vendors enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.stock_movements enable row level security;

-- ---------- Branches ----------
create policy "branches_select_active_users" on public.branches
  for select using (
    public.current_user_is_active()
    and (public.current_user_role() = 'owner' or id = public.current_user_branch_id())
  );

create policy "branches_write_owner" on public.branches
  for all using (public.current_user_role() = 'owner')
  with check (public.current_user_role() = 'owner');

-- ---------- Store Settings ----------
create policy "store_settings_select" on public.store_settings
  for select using (public.current_user_is_active());

create policy "store_settings_update_admin" on public.store_settings
  for update using (public.current_user_role() in ('owner', 'admin'))
  with check (public.current_user_role() in ('owner', 'admin'));

-- ---------- Profiles ----------
create policy "profiles_select_self_or_admin" on public.profiles
  for select using (
    id = auth.uid()
    or (
      public.current_user_role() = 'owner'
    )
    or (
      public.current_user_role() = 'admin'
      and branch_id = public.current_user_branch_id()
    )
  );

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid() and public.current_user_is_active())
  with check (
    id = auth.uid()
    and role = public.current_user_role()
    and branch_id is not distinct from public.current_user_branch_id()
    and is_active = true
  );

-- ---------- Categories ----------
create policy "categories_select" on public.categories
  for select using (public.current_user_is_active());

create policy "categories_write_staff" on public.categories
  for all using (public.current_user_role() in ('owner', 'admin', 'gudang'))
  with check (public.current_user_role() in ('owner', 'admin', 'gudang'));

-- ---------- Products ----------
create policy "products_select" on public.products
  for select using (public.current_user_is_active());

create policy "products_write_staff" on public.products
  for all using (public.current_user_role() in ('owner', 'admin', 'gudang'))
  with check (public.current_user_role() in ('owner', 'admin', 'gudang'));

-- ---------- Branch Stocks ----------
create policy "branch_stocks_select" on public.branch_stocks
  for select using (public.can_access_branch(branch_id));

create policy "branch_stocks_write_staff" on public.branch_stocks
  for all using (
    public.current_user_role() in ('owner', 'admin', 'gudang')
    and public.can_access_branch(branch_id)
  )
  with check (
    public.current_user_role() in ('owner', 'admin', 'gudang')
    and public.can_access_branch(branch_id)
  );

-- ---------- Customers ----------
create policy "customers_select" on public.customers
  for select using (public.current_user_is_active());

create policy "customers_write_sales" on public.customers
  for all using (public.current_user_role() in ('owner', 'admin', 'kasir'))
  with check (public.current_user_role() in ('owner', 'admin', 'kasir'));

-- ---------- Vendors ----------
create policy "vendors_select" on public.vendors
  for select using (public.current_user_role() in ('owner', 'admin', 'gudang'));

create policy "vendors_write" on public.vendors
  for all using (public.current_user_role() in ('owner', 'admin', 'gudang'))
  with check (public.current_user_role() in ('owner', 'admin', 'gudang'));

-- ---------- Sales Orders (write melalui RPC create_sales_order / void_sales_order) ----------
create policy "sales_orders_select" on public.sales_orders
  for select using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'kasir')
  );

-- ---------- Sales Order Items ----------
create policy "sales_order_items_select" on public.sales_order_items
  for select using (
    exists (
      select 1 from public.sales_orders o
      where o.id = sales_order_items.order_id
        and public.can_access_branch(o.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'kasir')
    )
  );

-- ---------- Purchase Orders ----------
create policy "purchase_orders_select" on public.purchase_orders
  for select using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'gudang')
  );

create policy "purchase_orders_insert" on public.purchase_orders
  for insert with check (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'gudang')
  );

create policy "purchase_orders_update" on public.purchase_orders
  for update using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'gudang')
  );

create policy "purchase_orders_delete" on public.purchase_orders
  for delete using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin')
    and status = 'pending'
  );

-- ---------- Purchase Order Items ----------
create policy "purchase_order_items_all" on public.purchase_order_items
  for all using (
    exists (
      select 1 from public.purchase_orders po
      where po.id = purchase_order_items.po_id
        and public.can_access_branch(po.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'gudang')
    )
  )
  with check (
    exists (
      select 1 from public.purchase_orders po
      where po.id = purchase_order_items.po_id
        and public.can_access_branch(po.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'gudang')
    )
  );

-- ---------- Stock Movements ----------
create policy "stock_movements_select" on public.stock_movements
  for select using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'gudang')
  );

-- ---------- Storage Policies (product-images) ----------
create policy "product_images_public_read" on storage.objects
  for select using (bucket_id = 'product-images');

create policy "product_images_staff_upload" on storage.objects
  for insert with check (
    bucket_id = 'product-images'
    and public.current_user_role() in ('owner', 'admin', 'gudang')
  );

create policy "product_images_staff_delete" on storage.objects
  for delete using (
    bucket_id = 'product-images'
    and public.current_user_role() in ('owner', 'admin', 'gudang')
  );

-- =============================================================================
-- CashierPro Migration 0004: Nota Pembayaran Tempo, Surat Invoice & Pelunasan
-- File: supabase/migrations/0004_tempo_invoice.sql
-- =============================================================================

-- ---------- 1. Tambah kolom tempo pada sales_orders ----------
alter table public.sales_orders
  drop constraint if exists sales_orders_payment_method_check;

alter table public.sales_orders
  add constraint sales_orders_payment_method_check
  check (payment_method in ('cash', 'transfer', 'qris', 'tempo'));

alter table public.sales_orders
  add column if not exists payment_status text not null default 'paid';

alter table public.sales_orders
  drop constraint if exists sales_orders_payment_status_check;

alter table public.sales_orders
  add constraint sales_orders_payment_status_check
  check (payment_status in ('paid', 'partial', 'unpaid'));

alter table public.sales_orders
  add column if not exists due_days integer check (due_days is null or due_days >= 0);

alter table public.sales_orders
  add column if not exists due_date date;

alter table public.sales_orders
  add column if not exists paid_at timestamptz;

-- Backfill transaksi lama yang lunas
update public.sales_orders
set paid_at = coalesce(paid_at, created_at)
where payment_status = 'paid' and paid_at is null;

create index if not exists idx_sales_orders_payment_status on public.sales_orders(branch_id, payment_status);
create index if not exists idx_sales_orders_due_date on public.sales_orders(due_date);

-- ---------- 2. Tambah info rekening pada store_settings ----------
alter table public.store_settings
  add column if not exists bank_info text not null default '';

-- ---------- 3. Tabel order_payments (Riwayat DP & Cicilan Permanen) ----------
create table if not exists public.order_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.sales_orders(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('cash', 'transfer', 'qris')),
  note text not null default '',
  received_by uuid references public.profiles(id) on delete set null,
  received_by_name text not null default 'System',
  paid_at timestamptz not null default now()
);

create index if not exists idx_order_payments_order_id on public.order_payments(order_id, paid_at desc);
create index if not exists idx_order_payments_branch_date on public.order_payments(branch_id, paid_at desc);

alter table public.order_payments enable row level security;

drop policy if exists "order_payments_select" on public.order_payments;
create policy "order_payments_select" on public.order_payments
  for select using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'kasir')
  );

-- ---------- 4. Hapus overload lama create_sales_order jika ada ----------
drop function if exists public.create_sales_order(uuid, uuid, text, numeric, jsonb, text, boolean);
drop function if exists public.create_sales_order(uuid, uuid, text, numeric, jsonb, text, boolean, integer, date);

-- ---------- 5. Update RPC create_sales_order (dukung metode 'tempo' & DP) ----------
create or replace function public.create_sales_order(
  p_branch_id uuid,
  p_customer_id uuid,
  p_payment_method text,
  p_amount_paid numeric,
  p_items jsonb,
  p_notes text default '',
  p_is_manual_receipt boolean default false,
  p_due_days integer default null,
  p_due_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_cashier_name text;
  v_customer_name text := 'Walk-in Customer';
  v_invoice_number text;
  v_order_id uuid;
  v_item jsonb;
  v_prod record;
  v_stock integer;
  v_new_stock integer;
  v_product_id uuid;
  v_qty integer;
  v_unit_price numeric(14,2);
  v_unit_cost numeric(14,2);
  v_discount numeric(14,2);
  v_tax_rate numeric(5,2);
  v_name text;
  v_sku text;
  v_line_base numeric(14,2);
  v_line_tax numeric(14,2);
  v_line_disc numeric(14,2);
  v_line_total numeric(14,2);
  v_sub_total numeric(14,2) := 0;
  v_discount_total numeric(14,2) := 0;
  v_tax_total numeric(14,2) := 0;
  v_grand_total numeric(14,2) := 0;
  v_total_profit numeric(14,2) := 0;
  v_change numeric(14,2) := 0;
  v_paid numeric(14,2) := greatest(0, coalesce(p_amount_paid, 0));
  v_payment_status text := 'paid';
  v_due_days integer := null;
  v_due_date date := null;
  v_paid_at timestamptz := null;
begin
  if v_user_id is null then
    raise exception 'Unauthorized: silakan login terlebih dahulu.';
  end if;

  select role, full_name into v_role, v_cashier_name
  from public.profiles
  where id = v_user_id and is_active = true;

  if v_role is null or v_role not in ('owner', 'admin', 'kasir') then
    raise exception 'Forbidden: role Anda tidak memiliki izin membuat transaksi.';
  end if;

  if not public.can_access_branch(p_branch_id) then
    raise exception 'Forbidden: Anda tidak memiliki akses ke cabang ini.';
  end if;

  if p_payment_method not in ('cash', 'transfer', 'qris', 'tempo') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang belanja kosong.';
  end if;

  if p_customer_id is not null then
    select name into v_customer_name from public.customers where id = p_customer_id;
    if v_customer_name is null then
      v_customer_name := 'Walk-in Customer';
    end if;
  end if;

  if p_payment_method = 'tempo' then
    if p_due_date is not null then
      v_due_date := p_due_date;
      v_due_days := greatest(0, (p_due_date - current_date));
    else
      v_due_days := greatest(0, coalesce(p_due_days, 7));
      v_due_date := current_date + v_due_days;
    end if;
  end if;

  v_invoice_number := public.next_invoice_number(p_branch_id);

  insert into public.sales_orders (
    branch_id, invoice_number, customer_id, customer_name_snapshot,
    cashier_id, cashier_name_snapshot, payment_method, payment_status,
    due_days, due_date, status, is_manual_receipt, notes
  ) values (
    p_branch_id, v_invoice_number, p_customer_id, v_customer_name,
    v_user_id, v_cashier_name, p_payment_method, 'paid',
    v_due_days, v_due_date, 'completed', coalesce(p_is_manual_receipt, false), coalesce(p_notes, '')
  )
  returning id into v_order_id;

  -- Proses setiap item
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_qty <= 0 then
      raise exception 'Jumlah (qty) item harus lebih dari 0.';
    end if;

    v_discount := greatest(0, coalesce((v_item->>'discount_per_unit')::numeric, 0));
    v_tax_rate := least(100, greatest(0, coalesce((v_item->>'tax_rate')::numeric, 0)));

    if (v_item->>'product_id') is not null and (v_item->>'product_id') <> '' then
      v_product_id := (v_item->>'product_id')::uuid;

      select id, sku, name, cost_price, selling_price, is_active
        into v_prod
      from public.products
      where id = v_product_id;

      if v_prod.id is null or v_prod.is_active = false then
        raise exception 'Produk tidak ditemukan atau sudah dinonaktifkan.';
      end if;

      -- Row lock pada stok cabang agar bebas race condition
      select stock into v_stock
      from public.branch_stocks
      where branch_id = p_branch_id and product_id = v_product_id
      for update;

      if v_stock is null or v_stock < v_qty then
        raise exception 'Stok tidak mencukupi untuk produk "%" (tersedia: %).', v_prod.name, coalesce(v_stock, 0);
      end if;

      v_new_stock := v_stock - v_qty;
      update public.branch_stocks
      set stock = v_new_stock
      where branch_id = p_branch_id and product_id = v_product_id;

      -- Gunakan harga asli dari database (anti manipulasi dari client)
      v_unit_price := v_prod.selling_price;
      v_unit_cost := v_prod.cost_price;
      v_name := v_prod.name;
      v_sku := v_prod.sku;

      insert into public.stock_movements (
        branch_id, product_id, type, qty_change, stock_after,
        reference_id, note, created_by
      ) values (
        p_branch_id, v_product_id, 'sale', -v_qty, v_new_stock,
        v_invoice_number, 'Penjualan ' || v_invoice_number, v_user_id
      );
    else
      if not coalesce(p_is_manual_receipt, false) then
        raise exception 'Item tanpa produk hanya diperbolehkan pada fitur Buat Nota Manual.';
      end if;
      v_product_id := null;
      v_name := trim(coalesce(v_item->>'name', 'Item Manual'));
      v_sku := trim(coalesce(v_item->>'sku', 'MANUAL'));
      v_unit_price := greatest(0, coalesce((v_item->>'unit_price')::numeric, 0));
      v_unit_cost := 0;
    end if;

    v_discount := least(v_discount, v_unit_price);
    v_line_disc := v_discount * v_qty;
    v_line_base := (v_unit_price - v_discount) * v_qty;
    v_line_tax := round(v_line_base * (v_tax_rate / 100.0), 2);
    v_line_total := v_line_base + v_line_tax;

    insert into public.sales_order_items (
      order_id, product_id, product_name_snapshot, sku_snapshot,
      unit_price, unit_cost, discount_per_unit, qty, tax_rate, line_total
    ) values (
      v_order_id, v_product_id, v_name, v_sku,
      v_unit_price, v_unit_cost, v_discount, v_qty, v_tax_rate, v_line_total
    );

    v_sub_total := v_sub_total + v_line_base;
    v_discount_total := v_discount_total + v_line_disc;
    v_tax_total := v_tax_total + v_line_tax;
    v_grand_total := v_grand_total + v_line_total;
    if v_product_id is not null then
      v_total_profit := v_total_profit + ((v_unit_price - v_discount - v_unit_cost) * v_qty);
    end if;
  end loop;

  if p_payment_method = 'tempo' then
    if v_paid > v_grand_total then
      raise exception 'Uang muka (DP) tidak boleh melebihi total tagihan (%).', v_grand_total;
    end if;

    v_change := 0;
    if v_paid <= 0 then
      v_payment_status := 'unpaid';
      v_paid_at := null;
    elsif v_paid < v_grand_total then
      v_payment_status := 'partial';
      v_paid_at := null;
    else
      v_payment_status := 'paid';
      v_paid_at := now();
    end if;

    -- Catat DP awal ke order_payments bila DP > 0
    if v_paid > 0 then
      insert into public.order_payments (
        order_id, branch_id, amount, payment_method, note,
        received_by, received_by_name
      ) values (
        v_order_id, p_branch_id, v_paid, 'cash', 'Pembayaran awal / DP',
        v_user_id, v_cashier_name
      );
    end if;
  else
    if v_paid < v_grand_total then
      raise exception 'Nominal bayar (%) kurang dari total tagihan (%).', v_paid, v_grand_total;
    end if;
    v_change := greatest(0, v_paid - v_grand_total);
    v_payment_status := 'paid';
    v_paid_at := now();
  end if;

  update public.sales_orders
  set sub_total = v_sub_total,
      discount_total = v_discount_total,
      tax_total = v_tax_total,
      grand_total = v_grand_total,
      amount_paid = v_paid,
      change_amount = v_change,
      total_profit = v_total_profit,
      payment_status = v_payment_status,
      paid_at = v_paid_at
  where id = v_order_id;

  return jsonb_build_object(
    'id', v_order_id,
    'invoice_number', v_invoice_number,
    'grand_total', v_grand_total,
    'amount_paid', v_paid,
    'change_amount', v_change,
    'payment_status', v_payment_status,
    'due_date', v_due_date,
    'due_days', v_due_days
  );
end;
$$;

-- ---------- 6. RPC Baru settle_tempo_order (Pelunasan / Cicilan Atomik) ----------
create or replace function public.settle_tempo_order(
  p_order_id uuid,
  p_amount numeric,
  p_method text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_user_name text;
  v_order record;
  v_remaining numeric(14,2);
  v_new_paid numeric(14,2);
  v_new_remaining numeric(14,2);
  v_new_status text;
  v_payment_id uuid;
begin
  if v_user_id is null then
    raise exception 'Unauthorized: silakan login terlebih dahulu.';
  end if;

  select role, full_name into v_role, v_user_name
  from public.profiles
  where id = v_user_id and is_active = true;

  if v_role is null or v_role not in ('owner', 'admin', 'kasir') then
    raise exception 'Forbidden: tidak memiliki izin mencatat pelunasan.';
  end if;

  if p_method not in ('cash', 'transfer', 'qris') then
    raise exception 'Metode pelunasan tidak valid.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Nominal pembayaran harus lebih dari 0.';
  end if;

  select * into v_order
  from public.sales_orders
  where id = p_order_id
  for update;

  if v_order.id is null then
    raise exception 'Nota tidak ditemukan.';
  end if;

  if not public.can_access_branch(v_order.branch_id) then
    raise exception 'Forbidden: nota berada di cabang lain.';
  end if;

  if v_order.status = 'void' then
    raise exception 'Nota sudah dibatalkan (Void).';
  end if;

  if v_order.payment_status = 'paid' then
    raise exception 'Nota ini sudah lunas.';
  end if;

  v_remaining := greatest(0, v_order.grand_total - v_order.amount_paid);
  if p_amount > v_remaining then
    raise exception 'Nominal pembayaran (%) melebihi sisa tagihan (%).', p_amount, v_remaining;
  end if;

  insert into public.order_payments (
    order_id, branch_id, amount, payment_method, note,
    received_by, received_by_name
  ) values (
    p_order_id, v_order.branch_id, p_amount, p_method,
    coalesce(nullif(trim(p_note), ''), case when p_amount = v_remaining then 'Pelunasan penuh' else 'Pembayaran cicilan' end),
    v_user_id, v_user_name
  )
  returning id into v_payment_id;

  v_new_paid := v_order.amount_paid + p_amount;
  v_new_remaining := greatest(0, v_order.grand_total - v_new_paid);

  if v_new_remaining <= 0 then
    v_new_status := 'paid';
  else
    v_new_status := 'partial';
  end if;

  update public.sales_orders
  set amount_paid = v_new_paid,
      payment_status = v_new_status,
      paid_at = case when v_new_status = 'paid' then now() else paid_at end
  where id = p_order_id;

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'order_id', p_order_id,
    'invoice_number', v_order.invoice_number,
    'amount_paid', v_new_paid,
    'remaining', v_new_remaining,
    'payment_status', v_new_status
  );
end;
$$;

-- =============================================================================
-- CashierPro Migration 0005: Penawaran Harga (Quotations) & Penggajian Project
-- File: supabase/migrations/0005_quotations_payroll.sql
-- =============================================================================

-- ---------- Sequences ----------
create sequence if not exists public.quotation_seq start 1;
create sequence if not exists public.payroll_seq start 1;

-- ---------- Helper Generator Nomor ----------
create or replace function public.next_quotation_number(p_branch_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_seq bigint;
begin
  select invoice_prefix into v_prefix from public.branches where id = p_branch_id;
  if v_prefix is null then
    v_prefix := 'QUO';
  end if;
  v_seq := nextval('public.quotation_seq');
  return 'QUO-' || v_prefix || '-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

create or replace function public.next_payroll_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
begin
  v_seq := nextval('public.payroll_seq');
  return 'PAY-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- =============================================================================
-- 1. PENAWARAN HARGA (QUOTATIONS)
-- =============================================================================
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  quotation_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name_snapshot text not null default 'Walk-in Customer',
  customer_phone_snapshot text not null default '',
  customer_email_snapshot text not null default '',
  customer_address_snapshot text not null default '',
  subject text not null default 'Penawaran Harga Barang & Jasa',
  intro_text text not null default 'Dengan hormat, bersama surat ini kami bermaksud menyampaikan penawaran harga terbaik untuk kebutuhan Bapak/Ibu sebagai berikut:',
  valid_days integer not null default 14 check (valid_days >= 0),
  valid_until date not null default (current_date + 14),
  sub_total numeric(14,2) not null default 0,
  discount_total numeric(14,2) not null default 0,
  tax_total numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  status text not null default 'draft' check (status in ('draft', 'sent', 'approved', 'rejected', 'converted')),
  converted_order_id uuid references public.sales_orders(id) on delete set null,
  notes text not null default '',
  terms text not null default '1. Harga berlaku sesuai masa berlaku surat penawaran.' || E'\n' || '2. Waktu pengerjaan/pengiriman dikonfirmasi setelah PO atau persetujuan diterima.' || E'\n' || '3. Pembayaran dapat dilakukan melalui transfer ke rekening resmi kami.',
  created_by uuid references public.profiles(id) on delete set null,
  created_by_name text not null default 'Admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_quotations_branch_date on public.quotations(branch_id, created_at desc);
create index if not exists idx_quotations_status on public.quotations(status);
create index if not exists idx_quotations_customer on public.quotations(customer_id);

drop trigger if exists trg_quotations_updated_at on public.quotations;
create trigger trg_quotations_updated_at
  before update on public.quotations
  for each row execute function public.handle_updated_at();

create table if not exists public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  sku_snapshot text not null default 'CUSTOM',
  unit text not null default 'pcs',
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  discount_per_unit numeric(14,2) not null default 0 check (discount_per_unit >= 0),
  qty integer not null default 1 check (qty > 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  line_total numeric(14,2) not null default 0,
  sort_order integer not null default 0
);

create index if not exists idx_quotation_items_quotation_id on public.quotation_items(quotation_id);

alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;

drop policy if exists "quotations_select" on public.quotations;
create policy "quotations_select" on public.quotations
  for select using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'kasir')
  );

drop policy if exists "quotations_insert" on public.quotations;
create policy "quotations_insert" on public.quotations
  for insert with check (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'kasir')
  );

drop policy if exists "quotations_update" on public.quotations;
create policy "quotations_update" on public.quotations
  for update using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'kasir')
  ) with check (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'kasir')
  );

drop policy if exists "quotations_delete" on public.quotations;
create policy "quotations_delete" on public.quotations
  for delete using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'kasir')
  );

drop policy if exists "quotation_items_select" on public.quotation_items;
create policy "quotation_items_select" on public.quotation_items
  for select using (
    exists (
      select 1 from public.quotations q
      where q.id = quotation_items.quotation_id
        and public.can_access_branch(q.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'kasir')
    )
  );

drop policy if exists "quotation_items_insert" on public.quotation_items;
create policy "quotation_items_insert" on public.quotation_items
  for insert with check (
    exists (
      select 1 from public.quotations q
      where q.id = quotation_items.quotation_id
        and public.can_access_branch(q.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'kasir')
    )
  );

drop policy if exists "quotation_items_update" on public.quotation_items;
create policy "quotation_items_update" on public.quotation_items
  for update using (
    exists (
      select 1 from public.quotations q
      where q.id = quotation_items.quotation_id
        and public.can_access_branch(q.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'kasir')
    )
  );

drop policy if exists "quotation_items_delete" on public.quotation_items;
create policy "quotation_items_delete" on public.quotation_items
  for delete using (
    exists (
      select 1 from public.quotations q
      where q.id = quotation_items.quotation_id
        and public.can_access_branch(q.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'kasir')
    )
  );

-- =============================================================================
-- 2. PENGGAJIAN KARYAWAN BERBASIS PROJECT (HARI x NOMINAL CUSTOM) — OWNER ONLY
-- =============================================================================
create table if not exists public.employee_salary_configs (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  default_daily_rate numeric(14,2) not null default 0 check (default_daily_rate >= 0),
  bank_account text not null default '',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_employee_salary_configs_updated_at on public.employee_salary_configs;
create trigger trg_employee_salary_configs_updated_at
  before update on public.employee_salary_configs
  for each row execute function public.handle_updated_at();

create table if not exists public.payroll_records (
  id uuid primary key default gen_random_uuid(),
  payroll_number text not null unique,
  branch_id uuid references public.branches(id) on delete set null,
  profile_id uuid references public.profiles(id) on delete set null,
  employee_name_snapshot text not null,
  employee_position_snapshot text not null default '',
  employee_phone_snapshot text not null default '',
  bank_account_snapshot text not null default '',
  period_year integer not null check (period_year >= 2000 and period_year <= 2100),
  period_month integer not null check (period_month >= 1 and period_month <= 12),
  period_label text not null default '',
  total_days numeric(10,2) not null default 0 check (total_days >= 0),
  projects_total numeric(14,2) not null default 0 check (projects_total >= 0),
  bonus numeric(14,2) not null default 0 check (bonus >= 0),
  deduction numeric(14,2) not null default 0 check (deduction >= 0),
  net_salary numeric(14,2) not null default 0,
  status text not null default 'draft' check (status in ('draft', 'paid')),
  payment_method text not null default 'transfer' check (payment_method in ('transfer', 'cash')),
  paid_at timestamptz,
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_by_name text not null default 'Owner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payroll_records_period on public.payroll_records(period_year desc, period_month desc, created_at desc);
create index if not exists idx_payroll_records_profile on public.payroll_records(profile_id);
create index if not exists idx_payroll_records_status on public.payroll_records(status);

drop trigger if exists trg_payroll_records_updated_at on public.payroll_records;
create trigger trg_payroll_records_updated_at
  before update on public.payroll_records
  for each row execute function public.handle_updated_at();

create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  payroll_id uuid not null references public.payroll_records(id) on delete cascade,
  project_name text not null,
  days numeric(10,2) not null default 1 check (days > 0),
  daily_rate numeric(14,2) not null default 0 check (daily_rate >= 0),
  line_total numeric(14,2) not null default 0,
  notes text not null default '',
  sort_order integer not null default 0
);

create index if not exists idx_payroll_items_payroll_id on public.payroll_items(payroll_id);

-- RLS ketat: HANYA OWNER yang boleh mengakses data penggajian
alter table public.employee_salary_configs enable row level security;
alter table public.payroll_records enable row level security;
alter table public.payroll_items enable row level security;

drop policy if exists "salary_configs_owner_all" on public.employee_salary_configs;
create policy "salary_configs_owner_all" on public.employee_salary_configs
  for all using (public.current_user_role() = 'owner' and public.current_user_is_active())
  with check (public.current_user_role() = 'owner' and public.current_user_is_active());

drop policy if exists "payroll_records_owner_all" on public.payroll_records;
create policy "payroll_records_owner_all" on public.payroll_records
  for all using (public.current_user_role() = 'owner' and public.current_user_is_active())
  with check (public.current_user_role() = 'owner' and public.current_user_is_active());

drop policy if exists "payroll_items_owner_all" on public.payroll_items;
create policy "payroll_items_owner_all" on public.payroll_items
  for all using (public.current_user_role() = 'owner' and public.current_user_is_active())
  with check (public.current_user_role() = 'owner' and public.current_user_is_active());

-- =============================================================================
-- CashierPro Migration 0006: Security Hardening & Data Integrity
-- File: supabase/migrations/0006_security_hardening.sql
-- Jalankan setelah 0005_quotations_payroll.sql di Supabase SQL Editor.
-- =============================================================================

-- ---------- 1. Perketat RLS Purchase Orders (anti bypass status & double restock) ----------
drop policy if exists "purchase_orders_update" on public.purchase_orders;
create policy "purchase_orders_update" on public.purchase_orders
  for update using (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'gudang')
    and status = 'pending'
  )
  with check (
    public.can_access_branch(branch_id)
    and public.current_user_role() in ('owner', 'admin', 'gudang')
    and status = 'pending'
  );

-- Kunci item PO agar tidak bisa diubah/ditambah/dihapus setelah status Received
drop policy if exists "purchase_order_items_all" on public.purchase_order_items;
drop policy if exists "purchase_order_items_select" on public.purchase_order_items;
drop policy if exists "purchase_order_items_write_pending" on public.purchase_order_items;

create policy "purchase_order_items_select" on public.purchase_order_items
  for select using (
    exists (
      select 1 from public.purchase_orders po
      where po.id = purchase_order_items.po_id
        and public.can_access_branch(po.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'gudang')
    )
  );

create policy "purchase_order_items_write_pending" on public.purchase_order_items
  for all using (
    exists (
      select 1 from public.purchase_orders po
      where po.id = purchase_order_items.po_id
        and public.can_access_branch(po.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'gudang')
        and po.status = 'pending'
    )
  )
  with check (
    exists (
      select 1 from public.purchase_orders po
      where po.id = purchase_order_items.po_id
        and public.can_access_branch(po.branch_id)
        and public.current_user_role() in ('owner', 'admin', 'gudang')
        and po.status = 'pending'
    )
  );

-- ---------- 2. Perketat RLS Quotations (converted tidak bisa dihapus kasir) ----------
drop policy if exists "quotations_delete" on public.quotations;
create policy "quotations_delete" on public.quotations
  for delete using (
    public.can_access_branch(branch_id)
    and (
      public.current_user_role() in ('owner', 'admin')
      or (public.current_user_role() = 'kasir' and status <> 'converted')
    )
  );

-- ---------- 3. Kunci Slip Gaji yang Sudah Dibayar (status = 'paid') ----------
create or replace function public.prevent_edit_paid_payroll()
returns trigger
language plpgsql
as $$
begin
  -- Izinkan DELETE dari API admin/owner jika memang diperlukan (atau reset database)
  if tg_op = 'UPDATE' and old.status = 'paid' then
    raise exception 'Slip gaji yang sudah dibayar (Paid) terkunci dan tidak dapat diubah.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_edit_paid_payroll on public.payroll_records;
create trigger trg_prevent_edit_paid_payroll
  before update on public.payroll_records
  for each row execute function public.prevent_edit_paid_payroll();

drop policy if exists "payroll_items_owner_all" on public.payroll_items;
drop policy if exists "payroll_items_owner_select" on public.payroll_items;
drop policy if exists "payroll_items_owner_write_draft" on public.payroll_items;

create policy "payroll_items_owner_select" on public.payroll_items
  for select using (public.current_user_role() = 'owner' and public.current_user_is_active());

create policy "payroll_items_owner_write_draft" on public.payroll_items
  for all using (
    public.current_user_role() = 'owner'
    and public.current_user_is_active()
    and exists (
      select 1 from public.payroll_records pr
      where pr.id = payroll_items.payroll_id
        and pr.status = 'draft'
    )
  )
  with check (
    public.current_user_role() = 'owner'
    and public.current_user_is_active()
    and exists (
      select 1 from public.payroll_records pr
      where pr.id = payroll_items.payroll_id
        and pr.status = 'draft'
    )
  );

-- ---------- 4. Perkuat Generator Nomor SECURITY DEFINER (cek auth & role) ----------
create or replace function public.next_invoice_number(p_branch_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_seq bigint;
begin
  if auth.uid() is null or not public.current_user_is_active() then
    raise exception 'Unauthorized.';
  end if;
  if public.current_user_role() not in ('owner', 'admin', 'kasir') then
    raise exception 'Forbidden.';
  end if;
  if not public.can_access_branch(p_branch_id) then
    raise exception 'Forbidden: tidak memiliki akses ke cabang ini.';
  end if;

  select invoice_prefix into v_prefix from public.branches where id = p_branch_id;
  if v_prefix is null then
    v_prefix := 'INV';
  end if;
  v_seq := nextval('public.invoice_seq');
  return v_prefix || '-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

create or replace function public.next_po_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
begin
  if auth.uid() is null or not public.current_user_is_active() then
    raise exception 'Unauthorized.';
  end if;
  if public.current_user_role() not in ('owner', 'admin', 'gudang') then
    raise exception 'Forbidden.';
  end if;

  v_seq := nextval('public.po_seq');
  return 'PO-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

create or replace function public.next_quotation_number(p_branch_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_seq bigint;
begin
  if auth.uid() is null or not public.current_user_is_active() then
    raise exception 'Unauthorized.';
  end if;
  if public.current_user_role() not in ('owner', 'admin', 'kasir') then
    raise exception 'Forbidden.';
  end if;
  if not public.can_access_branch(p_branch_id) then
    raise exception 'Forbidden: tidak memiliki akses ke cabang ini.';
  end if;

  select invoice_prefix into v_prefix from public.branches where id = p_branch_id;
  if v_prefix is null then
    v_prefix := 'QUO';
  end if;
  v_seq := nextval('public.quotation_seq');
  return 'QUO-' || v_prefix || '-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

create or replace function public.next_payroll_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
begin
  if auth.uid() is null or not public.current_user_is_active() then
    raise exception 'Unauthorized.';
  end if;
  if public.current_user_role() <> 'owner' then
    raise exception 'Forbidden: hanya Owner yang dapat membuat nomor slip gaji.';
  end if;

  v_seq := nextval('public.payroll_seq');
  return 'PAY-' || to_char(now(), 'YYYYMM') || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- Revoke execute dari public/anon untuk fungsi generator nomor
revoke execute on function public.next_invoice_number(uuid) from public, anon;
revoke execute on function public.next_po_number() from public, anon;
revoke execute on function public.next_quotation_number(uuid) from public, anon;
revoke execute on function public.next_payroll_number() from public, anon;

grant execute on function public.next_invoice_number(uuid) to authenticated;
grant execute on function public.next_po_number() to authenticated;
grant execute on function public.next_quotation_number(uuid) to authenticated;
grant execute on function public.next_payroll_number() to authenticated;

-- ---------- 5. Pastikan hanya Owner/Admin/Kasir yang dapat memanggil helper konversi ----------
create or replace function public.is_valid_uuid(p_val text)
returns boolean
language sql
immutable
as $$
  select p_val ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
$$;

-- =============================================================================
-- In-Tech Management — Setup Data Awal Bersih (Tanpa Data Dummy)
-- File: supabase/seed.sql
-- =============================================================================

-- 1. Pengaturan Toko Default
insert into public.store_settings (id, store_name, currency, default_tax_rate, default_paper_size, receipt_footer)
values (1, 'In-Tech', 'Rp', 11.00, '58mm', 'Terima kasih telah berbelanja!')
on conflict (id) do nothing;

-- 2. Cabang Utama Default
insert into public.branches (code, name, address, phone, invoice_prefix, is_active)
values
  ('CAB-01', 'Yogyakarta', 'Jl. Malioboro No. 45, Yogyakarta', '+62 812-3456-7890', 'YGY', true)
on conflict (code) do nothing;

-- 3. Pelanggan default kasir (opsional)
insert into public.customers (name, phone, email, address)
values
  ('Walk-in Customer', '', '', 'Kasir Toko')
on conflict do nothing;

-- =============================================================================
-- PENTING — MEMBUAT AKUN OWNER PERTAMA:
-- 1. Buka Supabase Dashboard -> Authentication -> Users -> Add User
--    (centang "Auto Confirm User"). Matikan "Enable Sign Ups" di Auth Settings.
-- 2. Salin User UID hasil pembuatan, lalu jalankan SQL berikut:
--
--    insert into public.profiles (id, branch_id, full_name, email, role, position, phone, is_active)
--    values (
--      'PASTE_USER_UUID_DI_SINI',
--      null, -- null = owner dapat mengakses semua cabang
--      'Owner In-Tech',
--      'owner@tokoanda.com',
--      'owner',
--      'Pemilik Toko',
--      '081234567890',
--      true
--    );
-- =============================================================================

-- =============================================================================
-- In-Tech Management Migration 0007: Performance Indexes & Customer Stats RPC
-- File: supabase/migrations/0007_perf_indexes_rpc.sql
-- =============================================================================

-- Index gabungan untuk mempercepat Dashboard, Riwayat Penjualan & Pelunasan Nota
create index if not exists idx_sales_orders_branch_status_date
  on public.sales_orders(branch_id, status, created_at desc);

create index if not exists idx_sales_orders_branch_receivables
  on public.sales_orders(branch_id, status, payment_status, due_date);

create index if not exists idx_sales_orders_customer_completed
  on public.sales_orders(customer_id)
  where status = 'completed';

-- RPC agregasi statistik pelanggan langsung di PostgreSQL (menghindari tarik semua sales_orders ke Next.js)
create or replace function public.get_customer_stats()
returns table (
  customer_id uuid,
  order_count bigint,
  total_spent numeric(14,2),
  total_debt numeric(14,2)
)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.customer_id,
    count(*)::bigint as order_count,
    coalesce(sum(o.grand_total), 0)::numeric(14,2) as total_spent,
    coalesce(
      sum(
        case
          when o.payment_status <> 'paid'
            then greatest(0, o.grand_total - o.amount_paid)
          else 0
        end
      ),
      0
    )::numeric(14,2) as total_debt
  from public.sales_orders o
  where o.customer_id is not null
    and o.status = 'completed'
    and public.current_user_is_active()
    and public.current_user_role() in ('owner', 'admin', 'kasir')
    and public.can_access_branch(o.branch_id)
  group by o.customer_id;
$$;

revoke execute on function public.get_customer_stats() from public, anon;
grant execute on function public.get_customer_stats() to authenticated;

-- =============================================================================
-- In-Tech Management Migration 0008: Katalog Publik, Pricelist & Paket Bundling
-- File: supabase/migrations/0008_public_catalog.sql
-- =============================================================================

-- ---------- Helper slugify sederhana ----------
create or replace function public.slugify_text(input text)
returns text
language sql
immutable
as $$
  select trim(both '-' from regexp_replace(lower(coalesce(input, '')), '[^a-z0-9]+', '-', 'g'));
$$;

-- ---------- 1. Kolom tambahan pada products ----------
alter table public.products
  add column if not exists show_in_catalog boolean not null default true;

alter table public.products
  add column if not exists catalog_description text not null default '';

alter table public.products
  add column if not exists hide_price boolean not null default false;

create index if not exists idx_products_public_catalog
  on public.products(is_active, show_in_catalog, category_id);

-- ---------- 2. Kolom slug pada categories ----------
alter table public.categories
  add column if not exists slug text;

update public.categories
set slug = public.slugify_text(name)
where slug is null or trim(slug) = '';

-- Pastikan tidak ada slug duplikat bila ada nama kategori mirip
do $$
declare
  r record;
  v_slug text;
begin
  for r in
    select id, name, row_number() over (partition by public.slugify_text(name) order by created_at, id) as rn
    from public.categories
  loop
    v_slug := public.slugify_text(r.name);
    if v_slug = '' then
      v_slug := 'kategori-' || left(r.id::text, 6);
    elsif r.rn > 1 then
      v_slug := v_slug || '-' || r.rn;
    end if;
    update public.categories set slug = v_slug where id = r.id;
  end loop;
end;
$$;

create unique index if not exists idx_categories_slug_unique
  on public.categories(slug);

create or replace function public.handle_category_slug()
returns trigger
language plpgsql
as $$
begin
  if new.slug is null or trim(new.slug) = '' then
    new.slug := public.slugify_text(new.name);
  else
    new.slug := public.slugify_text(new.slug);
  end if;
  if new.slug = '' then
    new.slug := 'kategori-' || left(gen_random_uuid()::text, 6);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_categories_slug on public.categories;
create trigger trg_categories_slug
  before insert or update of name, slug on public.categories
  for each row execute function public.handle_category_slug();

-- ---------- 3. Tabel Paket / Bundling (mis. Paket CCTV 1) ----------
create table if not exists public.catalog_packages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  badge text not null default '',
  description text not null default '',
  image_url text,
  compare_price numeric(14,2) not null default 0 check (compare_price >= 0),
  package_price numeric(14,2) not null default 0 check (package_price >= 0),
  hide_price boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_catalog_packages_active
  on public.catalog_packages(is_active, sort_order, created_at desc);

drop trigger if exists trg_catalog_packages_updated_at on public.catalog_packages;
create trigger trg_catalog_packages_updated_at
  before update on public.catalog_packages
  for each row execute function public.handle_updated_at();

create table if not exists public.catalog_package_items (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.catalog_packages(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  item_name text not null,
  qty numeric(10,2) not null default 1 check (qty > 0),
  unit text not null default 'pcs',
  note text not null default '',
  sort_order integer not null default 0
);

create index if not exists idx_catalog_package_items_package_id
  on public.catalog_package_items(package_id, sort_order);

-- ---------- 4. RLS Policies (Publik membaca lewat Server Component aman) ----------
alter table public.catalog_packages enable row level security;
alter table public.catalog_package_items enable row level security;

drop policy if exists "catalog_packages_select_staff" on public.catalog_packages;
create policy "catalog_packages_select_staff" on public.catalog_packages
  for select using (public.current_user_is_active());

drop policy if exists "catalog_packages_write_staff" on public.catalog_packages;
create policy "catalog_packages_write_staff" on public.catalog_packages
  for all using (public.current_user_role() in ('owner', 'admin', 'gudang'))
  with check (public.current_user_role() in ('owner', 'admin', 'gudang'));

drop policy if exists "catalog_package_items_select_staff" on public.catalog_package_items;
create policy "catalog_package_items_select_staff" on public.catalog_package_items
  for select using (public.current_user_is_active());

drop policy if exists "catalog_package_items_write_staff" on public.catalog_package_items;
create policy "catalog_package_items_write_staff" on public.catalog_package_items
  for all using (public.current_user_role() in ('owner', 'admin', 'gudang'))
  with check (public.current_user_role() in ('owner', 'admin', 'gudang'));

-- =============================================================================
-- In-Tech Management Migration 0009: Simulasi RAB Pemasangan CCTV
-- File: supabase/migrations/0009_rab_simulator.sql
-- =============================================================================

create table if not exists public.rab_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  slot text not null check (
    slot in (
      'camera_indoor',
      'camera_outdoor',
      'recorder_analog',
      'recorder_ip',
      'cable',
      'hdd',
      'install_service',
      'addon_monitor',
      'addon_conduit',
      'addon_power',
      'addon_connector',
      'addon_rack',
      'addon_other'
    )
  ),
  system_type text not null default 'both' check (system_type in ('analog', 'ip', 'both')),
  channel_capacity integer check (channel_capacity is null or channel_capacity > 0),
  storage_tb numeric(6,2) check (storage_tb is null or storage_tb > 0),
  custom_label text not null default '',
  unit text not null default '',
  manual_price numeric(14,2) not null default 0 check (manual_price >= 0),
  default_qty_mode text not null default 'manual' check (
    default_qty_mode in ('fixed', 'per_camera', 'per_conduit_3m', 'manual')
  ),
  default_qty numeric(10,2) not null default 1 check (default_qty >= 0),
  note text not null default '',
  is_default boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rab_items_active_slot
  on public.rab_items(is_active, slot, sort_order, created_at);

drop trigger if exists trg_rab_items_updated_at on public.rab_items;
create trigger trg_rab_items_updated_at
  before update on public.rab_items
  for each row execute function public.handle_updated_at();

alter table public.rab_items enable row level security;

drop policy if exists "rab_items_select_staff" on public.rab_items;
create policy "rab_items_select_staff" on public.rab_items
  for select using (public.current_user_is_active());

drop policy if exists "rab_items_write_staff" on public.rab_items;
create policy "rab_items_write_staff" on public.rab_items
  for all using (public.current_user_role() in ('owner', 'admin', 'gudang'))
  with check (public.current_user_role() in ('owner', 'admin', 'gudang'));
