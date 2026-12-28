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
