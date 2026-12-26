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
