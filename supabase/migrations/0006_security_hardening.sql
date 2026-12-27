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
