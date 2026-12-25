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
