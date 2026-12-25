# CashierPro — POS & Inventory Multi-Cabang

Aplikasi kasir (POS) dan manajemen inventori multi-cabang terpadu berbasis **Next.js (App Router)**, **Supabase (Auth, PostgreSQL, RLS, RPC, Storage)**, dan **Vercel**.

Desain visual diadaptasi dari prototipe [cashierpro_pos_inventory_management.html](./docs/prototype/cashierpro_pos_inventory_management.html).

## Fitur Utama
- **Login & Logout Aman** (Supabase Auth, HTTP-only cookies via `@supabase/ssr`, public sign-up dinonaktifkan, cek status aktif karyawan).
- **Multi-Cabang**: `branches` & `branch_stocks` terpisah per cabang + **Branch Switcher** untuk `owner`.
- **Dashboard**: KPI (`Penjualan`, `Jumlah Order`, `AOV`, `Estimasi Profit`), grafik tren (Bar/Line + filter 7/30/90 hari), Top 5 Produk, dan peringatan stok menipis.
- **Kasir (POS) Split-Screen 1 Halaman**: Katalog + pencarian/barcode Enter di kiri, keranjang/diskon/pajak/pembayaran di kanan (floating cart drawer di mobile). Transaksi diproses atomik melalui RPC `create_sales_order` dengan row-locking.
- **Input & Manajemen Barang**: SKU, kategori, satuan, harga modal/jual, stok per cabang, filter/sort tanpa kehilangan fokus, penyesuaian stok manual, riwayat mutasi stok (`stock_movements`), upload foto produk (opsional).
- **Penjualan & Void**: Filter tanggal/metode/status, ekspor CSV, void/retur atomik (`void_sales_order`) yang mengembalikan stok otomatis.
- **Nota Thermal 58mm & 80mm**: Cetak struk langsung via `@media print`, bagikan ringkasan ke WhatsApp, dan fitur **Buat Nota Manual** (`/receipts/new`).
- **Purchase Orders & Vendors**: Restock barang otomatis ke stok cabang tujuan via RPC `receive_purchase_order`.
- **User & Karyawan (`/users`)**: Pembuatan akun (email + password) server-only lewat `/api/admin/users` dengan `SUPABASE_SERVICE_ROLE_KEY`, pengaturan role (`owner`, `admin`, `kasir`, `gudang`), penempatan cabang, reset password, dan nonaktifkan akun.

## Setup Lokal

### 1. Install Dependencies
```bash
npm install
```

### 2. Siapkan Environment Variables
Salin `.env.example` menjadi `.env.local`, lalu isi dari project Supabase Anda (*Project Settings → API*):
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```
> **Penting:** Jangan pernah memberi prefix `NEXT_PUBLIC_` pada `SUPABASE_SERVICE_ROLE_KEY`.

### 3. Jalankan Migrasi SQL di Supabase
Buka **Supabase Dashboard → SQL Editor** (atau gunakan Supabase CLI lokal dengan Docker) dan jalankan berurutan:
1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_rpc_functions.sql`
3. `supabase/migrations/0003_rls_policies.sql`
4. `supabase/seed.sql` *(opsional — data cabang, produk, pelanggan, vendor awal)*

### 4. Buat Akun Owner Pertama
1. Di Supabase Dashboard → **Authentication → Sign In / Providers**, matikan **Allow new users to sign up**.
2. Buka **Authentication → Users → Add User** (centang *Auto Confirm User*).
3. Salin UUID user yang baru dibuat, lalu jalankan di SQL Editor:
```sql
insert into public.profiles (id, branch_id, full_name, email, role, position, phone, is_active)
values (
  'PASTE_USER_UUID_DI_SINI',
  null,
  'Owner CashierPro',
  'owner@tokoanda.com',
  'owner',
  'Pemilik Toko',
  '081234567890',
  true
);
```

### 5. Jalankan Aplikasi
```bash
npm run dev
```
Buka `http://localhost:3000` dan login menggunakan akun Owner di atas.

## Deploy ke Vercel
1. Push repository ke GitHub.
2. Import project di Vercel.
3. Tambahkan Environment Variables yang sama seperti `.env.local`.
4. Di Supabase Dashboard → **Authentication → URL Configuration**, tambahkan domain Vercel Anda ke **Site URL** & **Redirect URLs**.
