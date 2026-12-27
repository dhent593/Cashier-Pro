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
