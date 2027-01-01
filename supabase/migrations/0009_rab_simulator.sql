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
