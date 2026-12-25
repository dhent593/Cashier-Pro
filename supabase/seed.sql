-- =============================================================================
-- CashierPro Seed Data Awal (Opsional untuk Demo / Setup Awal)
-- File: supabase/seed.sql
-- =============================================================================

-- 1. Default Store Settings
insert into public.store_settings (id, store_name, currency, default_tax_rate, default_paper_size, receipt_footer)
values (1, 'CashierPro Store', 'Rp', 11.00, '58mm', 'Terima kasih telah berbelanja!')
on conflict (id) do nothing;

-- 2. Default Branch (Cabang Pusat + contoh Cabang 2)
insert into public.branches (code, name, address, phone, invoice_prefix, is_active)
values
  ('CAB-01', 'Cabang Pusat — Malioboro', 'Jl. Malioboro No. 45, Yogyakarta', '+62 812-3456-7890', 'PST', true),
  ('CAB-02', 'Cabang Sleman — Kaliurang', 'Jl. Kaliurang Km 6, Sleman', '+62 812-9876-5432', 'SLM', true)
on conflict (code) do nothing;

-- 3. Categories
insert into public.categories (name)
values ('T-Shirt'), ('Saree'), ('Blouse'), ('Kids'), ('Snacks')
on conflict (name) do nothing;

-- 4. Master Products (diadaptasi dari prototipe CashierPro)
insert into public.products (sku, name, category_id, unit, cost_price, selling_price, min_stock)
select v.sku, v.name, c.id, v.unit, v.cost_price, v.selling_price, v.min_stock
from (values
  ('FZ-001', 'Free Zone Sleeveless T-Shirts', 'T-Shirt', 'pcs', 21000, 32900, 5),
  ('JGD-01', 'J.G.D Original Tee', 'T-Shirt', 'pcs', 32000, 49900, 5),
  ('BS-003', 'But Stripers Classic', 'T-Shirt', 'pcs', 28000, 42900, 5),
  ('MD-004', 'Madhulata Saree', 'Saree', 'pcs', 85000, 119900, 4),
  ('LB-005', 'Linen Batik', 'Saree', 'pcs', 58000, 85500, 5),
  ('CC-006', 'Chanderi Cotton 2', 'Saree', 'pcs', 72000, 109900, 4),
  ('CS-007', 'Chanderi Silk', 'Saree', 'pcs', 135000, 199900, 3),
  ('OB-008', 'Organza Banarasi', 'Saree', 'pcs', 210000, 320000, 3),
  ('FSB-09', 'Full Sleeves Blouse', 'Blouse', 'pcs', 40000, 65000, 6),
  ('KPS-10', 'Kids Pant Set', 'Kids', 'set', 55000, 89000, 5),
  ('1234', 'Dairy Milk Chocolate', 'Snacks', 'pcs', 9000, 14000, 10),
  ('1235', 'Bingo Mad Angles', 'Snacks', 'pcs', 6000, 10000, 10)
) as v(sku, name, cat_name, unit, cost_price, selling_price, min_stock)
left join public.categories c on c.name = v.cat_name
on conflict (sku) do nothing;

-- 5. Initial Stock untuk kedua cabang
insert into public.branch_stocks (branch_id, product_id, stock)
select b.id, p.id,
  case
    when b.code = 'CAB-01' then
      case p.sku
        when 'FZ-001' then 20
        when 'JGD-01' then 12
        when 'BS-003' then 8
        when 'MD-004' then 9
        when 'LB-005' then 14
        when 'CC-006' then 7
        when 'CS-007' then 6
        when 'OB-008' then 4
        when 'FSB-09' then 25
        when 'KPS-10' then 18
        when '1234' then 45
        when '1235' then 38
        else 10
      end
    else 8
  end as stock
from public.branches b
cross join public.products p
on conflict (branch_id, product_id) do nothing;

-- 6. Customers
insert into public.customers (name, phone, email, address)
values
  ('Walk-in Customer', '081200000001', 'walkin@store.local', 'Kasir Toko'),
  ('Rina Wijaya', '081234567801', 'rina.wijaya@mail.com', 'Jl. Kaliurang Km 5, Yogyakarta'),
  ('Dimas Pratama', '085678901234', 'dimas.p@mail.com', 'Jl. Solo No. 12, Sleman'),
  ('Siti Rahma', '081398765432', 'siti.rahma@mail.com', 'Jl. Parangtritis Km 3, Bantul')
on conflict do nothing;

-- 7. Vendors
insert into public.vendors (name, contact_person, phone, email, address)
values
  ('Nusantara Textile Co.', 'Hendra Gunawan', '0274-555101', 'sales@nusantaratextile.id', 'Kawasan Industri Piyungan'),
  ('Batik Indah Mandiri', 'Dewi Lestari', '0271-788202', 'order@batikindah.id', 'Laweyan, Surakarta'),
  ('Surya FMCG Distributor', 'Agus Setiawan', '0274-444303', 'distro@suryafmcg.id', 'Jl. Magelang Km 7, Yogyakarta')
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
--      'Owner CashierPro',
--      'owner@tokoanda.com',
--      'owner',
--      'Pemilik Toko',
--      '081234567890',
--      true
--    );
-- =============================================================================
