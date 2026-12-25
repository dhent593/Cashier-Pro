# CashierPro — POS & Inventory Multi-Cabang

Aplikasi kasir (POS) dan manajemen inventori multi-cabang terpadu berbasis **Next.js 15 (App Router, TypeScript)**, **Tailwind CSS v4**, **Supabase (Auth, PostgreSQL, RLS, RPC, Storage)**, dan siap di-deploy ke **Vercel**.

Desain visual bertema **biru muda lembut & netral** yang responsif (desktop & mobile), diadaptasi dan ditingkatkan dari prototipe awal [cashierpro_pos_inventory_management.html](./docs/prototype/cashierpro_pos_inventory_management.html).

---

## Fitur Utama

- **Login & Logout Aman** — Supabase Auth berbasis email + password, HTTP-only cookies via `@supabase/ssr`, public sign-up dinonaktifkan, validasi JWT server-side (`getUser()`), serta pengecekan status aktif karyawan (`profiles.is_active`).
- **Multi-Cabang** — Master barang terpusat (`products`), stok terpisah per cabang (`branch_stocks`), prefix nomor nota per cabang, halaman kelola cabang (`/branches`), dan **Branch Switcher** di header untuk `owner`.
- **Dashboard (`/`)** — 4 KPI (`Penjualan`, `Jumlah Order`, `AOV`, `Estimasi Profit`), grafik tren Bar/Line (filter 7 / 30 / 90 hari), Top 5 Produk (doughnut), dan peringatan stok menipis.
- **Kasir / POS Split-Screen (`/pos`)** — Satu halaman cepat: katalog, filter kategori, dan scan barcode (tekan `Enter`) di kiri; keranjang, diskon/unit, pajak %, metode bayar (`Cash`, `Transfer`, `QRIS`), nominal cepat, dan kembalian di kanan (floating cart drawer di mobile). Diproses atomik lewat RPC `create_sales_order` dengan row-lock stok cabang.
- **Input & Manajemen Barang (`/inventory/new`, `/inventory`)** — Tambah barang baru (SKU unik, kategori, satuan, harga modal/jual, stok minimum, stok awal via RPC `adjust_branch_stock`, upload foto produk ke Supabase Storage), filter & sorting tanpa kehilangan fokus, penyesuaian stok manual, dan riwayat mutasi stok (`stock_movements`).
- **Penjualan & Void (`/sales`)** — Riwayat transaksi, filter metode/status/tanggal, ekspor CSV, dan **Void/Retur** atomik (`void_sales_order`) yang otomatis mengembalikan stok ke cabang asal.
- **Nota Thermal 58mm & 80mm (`/sales/[id]/receipt`, `/receipts/new`)** — Pratinjau & cetak langsung via `@media print`, tombol kirim ringkasan ke WhatsApp, serta fitur **Buat Nota Manual** (dari katalog atau item jasa/custom).
- **Pelanggan (`/customers`), Vendors (`/vendors`), & Purchase Orders (`/purchase-orders`)** — CRUD lengkap; klik status `Pending` pada PO untuk mengubah ke `Received` dan menambah stok cabang secara otomatis via RPC `receive_purchase_order`.
- **User & Akun Karyawan (`/users`)** — Pembuatan akun (email + password) aman lewat server-only route `/api/admin/users` (`SUPABASE_SERVICE_ROLE_KEY`), atur role & penempatan cabang, reset password, serta aktif/nonaktif akun tanpa menghapus histori transaksi.
- **Pengaturan (`/settings`)** — Pengaturan nama toko, mata uang (`Rp` / `₹` / `$`), tarif pajak default, ukuran kertas thermal default (`58mm` / `80mm`), footer nota, edit profil sendiri, dan ubah password.
- **UX Cepat & Responsif** — Navigasi tab **Stale-While-Revalidate** (menampilkan data lama seketika lalu memperbarui di latar belakang), skeleton khusus per halaman, progress bar tipis di header, layar penuh di monitor besar, serta **scroll khusus isi tabel (`tbody`)** dengan header kolom sticky (`thead`).

---

## Hak Akses (Role-Based Access Control)

| Menu | `owner` | `admin` | `kasir` | `gudang` |
| --- | :---: | :---: | :---: | :---: |
| Dashboard | Ya | Ya | Ya | Stok |
| Kasir (POS) & Buat Nota | Ya | Ya | Ya | - |
| Manajemen Barang | Ya | Ya | Lihat | Ya |
| Input Barang, PO, Vendors | Ya | Ya | - | Ya |
| Penjualan | Ya (bisa Void) | Ya (bisa Void) | Lihat & Cetak | - |
| Pelanggan | Ya | Ya | Ya | - |
| Cabang | Ya (CRUD) | Lihat | - | - |
| User & Karyawan | Ya | Ya (cabang sendiri, non-owner) | - | - |
| Pengaturan | Ya | Ya | Profil & Password | Profil & Password |

---

## Struktur Folder

```text
cashier-inventory/
├── docs/prototype/                 # File prototipe HTML awal
├── supabase/
│   ├── migrations/
│   │   ├── 0001_schema.sql         # Tabel, index, sequence, bucket storage
│   │   ├── 0002_rpc_functions.sql  # Auth helpers & RPC atomik
│   │   └── 0003_rls_policies.sql   # Row Level Security semua tabel
│   ├── seed.sql                    # Data awal demo
│   └── full_setup.sql              # Gabungan 0001–0003 + seed (1x copy-paste)
├── src/
│   ├── app/
│   │   ├── (auth)/login/           # Halaman login
│   │   ├── (dashboard)/            # Semua halaman utama (protected)
│   │   ├── api/admin/users/        # Route handler server-only kelola akun
│   │   ├── globals.css             # Token tema biru muda & style thermal print
│   │   └── layout.tsx
│   ├── components/                 # Komponen UI & client per modul
│   ├── lib/
│   │   ├── supabase/               # client, server, admin (server-only), middleware
│   │   ├── auth.ts                 # getAppContext() dengan React.cache + requireRole
│   │   ├── format.ts               # Formatter mata uang, tanggal, CSV, label
│   │   ├── nav.ts                  # Konfigurasi navigasi & judul halaman
│   │   └── validators/             # Schema validasi Zod
│   ├── types/database.ts           # Tipe TypeScript database
│   └── middleware.ts               # Refresh cookie auth & proteksi route
├── .env.example
├── .gitignore
├── next.config.ts
└── package.json
```

---

## Setup Lokal

### 1. Install Dependencies
```bash
npm install
```

### 2. Siapkan Environment Variables
Salin `.env.example` menjadi `.env.local`, lalu isi dari **Supabase Dashboard → Project Settings → API Keys**:
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **Penting:**
> - Jangan pernah memberi prefix `NEXT_PUBLIC_` pada `SUPABASE_SERVICE_ROLE_KEY`.
> - `.env.local` sudah otomatis diabaikan oleh `.gitignore` agar tidak ter-upload ke GitHub.

### 3. Setup Database Supabase
Buka **Supabase Dashboard → SQL Editor → New Query**, pilih salah satu cara:
- **Cara cepat (1x jalan):** copy-paste seluruh isi `supabase/full_setup.sql`, lalu klik **Run**.
- **Cara terpisah:** jalankan berurutan `0001_schema.sql` → `0002_rpc_functions.sql` → `0003_rls_policies.sql` → `seed.sql` *(opsional)*.

> **Tips performa:** Untuk pengguna di Indonesia, pilih region Supabase **Southeast Asia (Singapore / `ap-southeast-1`)**.

### 4. Buat Akun Owner Pertama
1. Di Supabase Dashboard → **Authentication → Sign In / Providers**, matikan **Allow new users to sign up**.
2. Buka **Authentication → Users → Add User** (centang **Auto Confirm User**).
3. Salin **User UID** yang baru dibuat, lalu jalankan di **SQL Editor**:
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
Buka URL yang tampil di terminal (default `http://localhost:3000`) dan login dengan akun Owner Anda.

---

## Script Tersedia

| Command | Keterangan |
| --- | --- |
| `npm run dev` | Menjalankan dev server lokal (Turbopack) |
| `npm run build` | Build produksi Next.js |
| `npm run start` | Menjalankan hasil build produksi secara lokal |
| `npm run typecheck` | Mengecek error TypeScript (`tsc --noEmit`) |
| `npm run lint` | Menjalankan ESLint |

---

## Deploy ke Vercel

1. Push repository ke GitHub *(pastikan `.env.local` tidak ikut ter-commit)*.
2. Import project di **Vercel Dashboard**.
3. Tambahkan Environment Variables yang sama seperti `.env.local`.
4. Di **Project Settings → Functions → Function Region**, pilih **Singapore (`sin1`)** agar satu region dengan Supabase `ap-southeast-1`.
5. Di **Supabase Dashboard → Authentication → URL Configuration**, tambahkan domain Vercel Anda ke **Site URL** dan **Redirect URLs**.
6. Jika `service_role` key sebelumnya sempat dibagikan/dipakai saat uji coba, **rotate** key tersebut di Supabase dan perbarui nilainya di Vercel.
