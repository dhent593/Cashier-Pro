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
