# CashierPro-POS — Sistem Kasir & Inventory Multi-Cabang

Aplikasi kasir (POS) dan manajemen inventori multi-cabang terpadu berbasis **Next.js 15 (App Router, TypeScript)**, **Tailwind CSS v4**, **Supabase (Auth, PostgreSQL, RLS, RPC, Storage)**, dan siap di-deploy ke **Vercel**.

Mengusung branding **IN-TECH (Innovation & Technology)** dengan tema **merah lembut & netral** yang responsif (desktop & mobile), full-width di monitor besar, serta **title bar tab browser dinamis** (`CashierPro-<Halaman>`).

> Prototipe awal tersimpan di [docs/prototype/cashierpro_pos_inventory_management.html](./docs/prototype/cashierpro_pos_inventory_management.html).

---

## Fitur Utama

### 1. Autentikasi, Keamanan & Multi-Cabang
- **Login & Logout Aman (`/login`)** — Supabase Auth berbasis email + password, HTTP-only cookies via `@supabase/ssr`, public sign-up dinonaktifkan, validasi JWT server-side (`getUser()`), dan pengecekan status aktif karyawan (`profiles.is_active`).
- **Multi-Cabang (`/branches`)** — Master produk terpusat (`products`), stok terpisah per cabang (`branch_stocks`), prefix nomor nota per cabang, dan **Branch Switcher** di header untuk `owner`.
- **Manajemen User & Karyawan (`/users`)** — Pembuatan akun (email + password) server-only lewat `/api/admin/users` (`SUPABASE_SERVICE_ROLE_KEY`), pengaturan role (`owner`, `admin`, `kasir`, `gudang`), penempatan cabang, reset password, dan aktif/nonaktif akun tanpa menghapus histori transaksi.

### 2. Dashboard (`/`)
- **4 KPI:** `Penjualan`, `Jumlah Order`, `AOV`, dan `Estimasi Profit`.
- **Grafik Interaktif:** Tren Penjualan (toggle Bar/Line) dengan **sliding pill filter `7` / `30` / `90` Hari**, timeline proporsional, serta animasi staggered saat berpindah rentang/tipe grafik.
- **Top 5 Produk Terjual (Doughnut):** ikut terfilter & beranimasi sesuai rentang `7` / `30` / `90` Hari.
- **Alert Otomatis:** banner **Nota Tempo Belum Lunas / Jatuh Tempo** (tautan ke `/receivables`) dan tabel **Peringatan Stok Menipis**.

### 3. Kasir / POS Split-Screen (`/pos`)
- **Layout Efisien:** daftar barang **list vertikal ramping** (scroll khusus di dalam list) di kiri agar panel **Perhitungan Kasir** di kanan lebih lebar dan **Total Harus Dibayar** tampil besar & jelas.
- **Pencarian & Barcode:** cari nama/SKU atau scan barcode lalu tekan `Enter`.
- **Customer Picker Searchable:** default ke *Walk-in Customer*, mendukung pencarian by **nama lengkap**, **kode pelanggan (`CUST-...`)**, **no. HP**, dan **email**, plus tombol **`+`** tambah pelanggan cepat.
- **Alur Checkout Popup Cepat (Tetap di `/pos`):**
  - Klik **Bayar & Cetak Nota** (atau shortcut **`F9` / `Ctrl+Enter`**) → **Popup Konfirmasi Pembayaran**.
  - Tekan **`Enter`** → simpan atomik via RPC `create_sales_order` → **Popup Preview Nota Thermal (58mm/80mm)** langsung terbuka tanpa pindah halaman (lengkap dengan banner kembalian besar, toggle `58mm`/`80mm`, **Print**, **Salin**, dan **WhatsApp** otomatis ke nomor HP pelanggan `62...`).
  - Tutup / tekan **`Esc`** → tetap di `/pos`, keranjang kosong, **stok di daftar kiri langsung berkurang secara optimistik**, dan kursor otomatis kembali ke kolom cari/scan SKU.

### 4. Input Barang & Manajemen Barang (`/inventory/new`, `/inventory`)
- **Input Barang Full-Width 2 Kolom (`/inventory/new`):**
  - Input **Harga Modal**, **Harga Jual**, **Batas Stok Minimum**, dan **Stok Awal** dilengkapi **pemisah titik ribuan otomatis** (contoh: `100.000`).
  - **Upload & live preview foto produk** ke Supabase Storage (`product-images`, maks. 2 MB).
  - Panel **Estimasi Margin & Stok** live (untung/unit, margin %, total modal & potensi omzet stok awal).
  - Stok awal disimpan atomik via RPC `adjust_branch_stock` beserta catatan audit awal.
- **Kelola Kategori (`CategoryManagerModal`):** tombol **`Kelola`** di `/inventory/new` dan **`Kategori`** di `/inventory` untuk **Tambah**, **Ubah Nama (Rename)**, dan **Hapus** kategori lengkap dengan hitungan jumlah barang aktif (`ON DELETE SET NULL` — barang aman menjadi *Tanpa Kategori*).
- **Manajemen Barang (`/inventory`):** 4 KPI inventori, filter (pencarian/kategori/status stok/harga maks.) tanpa kehilangan fokus, sorting kolom, penyesuaian stok manual, riwayat mutasi stok (`stock_movements`), dan **Hapus Barang pintar** (hapus permanen bila belum pernah dipakai transaksi/PO; arsip otomatis bila sudah punya riwayat agar nota lama tetap aman).

### 5. Penjualan, Buat Nota Tempo & Pelunasan Nota
- **Penjualan (`/sales`):** filter metode bayar (`Cash`/`Transfer`/`QRIS`/`Tempo`), filter status pembayaran (`Lunas`/`DP / Sebagian`/`Belum Lunas`), filter status order (`Selesai`/`Void`), rentang tanggal, ekspor CSV, badge *overdue* jatuh tempo, tombol **Lunasi**, **Cetak**, dan **Void/Retur** atomik (`void_sales_order`).
- **Buat Nota Full-Width (`/receipts/new`):**
  - Mendukung item dari katalog (potong stok) maupun item manual/jasa bebas.
  - **Customer Picker Searchable** + tombol **`+`** tambah pelanggan baru.
  - **Opsi Pembayaran `Tempo`** (`7` / `14` / `30` / custom hari atau pilih tanggal jatuh tempo), **DP / Uang Muka** opsional, input **Nominal Bayar / DP** berukuran besar dengan **kalkulasi live** (`Kurang Bayar` + tombol `Pakai Tempo →`, `Sisa Tagihan`, `DP Melebihi Total`, `Kembalian`, atau `Lunas / Uang Pas`).
- **Format Cetak 3 Mode (`/sales/[id]/receipt`):**
  - **Thermal `58mm`** · **Thermal `80mm`** · **Surat / Invoice A4 Detail** *(default otomatis A4 untuk nota Tempo/Manual)*.
  - Surat A4 mencakup kop toko/cabang, blok *Kepada Yth.* & syarat pembayaran, tabel rincian lengkap, **Terbilang** rupiah Indonesia, info rekening bank, **Riwayat Pembayaran / Cicilan**, status (`LUNAS` / `BELUM LUNAS` / `DP / SEBAGIAN`), dan kolom tanda tangan.
- **Pelunasan Nota / Piutang (`/receivables`):**
  - 4 KPI: **Total Piutang Aktif**, **Nota Belum Lunas**, **Jatuh Tempo (Overdue)**, **Tertagih Bulan Ini**.
  - 2 mode tampilan: **Daftar Nota** (cari no. nota/nama/kode/HP/email, filter overdue/belum bayar/DP/lunas, tombol **`Lunasi`**, **`Riwayat`**, **`Surat`**, **`Tagih WA`**) dan **Rekap per Pelanggan**.
  - Pelunasan/cicilan dicatat permanen di tabel **`order_payments`** lewat RPC atomik **`settle_tempo_order`** (row-lock `FOR UPDATE`, anti-overpayment).

### 6. Pelanggan, Vendors & Purchase Orders
- **Pelanggan (`/customers`):** CRUD lengkap dengan placeholder informatif, total order, total belanja, dan kolom **Piutang** tertaut ke `/receivables`.
- **Vendors (`/vendors`):** CRUD data supplier.
- **Purchase Orders (`/purchase-orders`):** buat PO per cabang; klik status `Pending` → `Received` untuk menambah stok cabang tujuan secara otomatis via RPC `receive_purchase_order`.

### 7. Pengaturan, Backup & Manajemen Database (`/settings`)
Layout **full-width 2 kolom responsif**:
- **Kiri (umum / admin):** Pengaturan Toko & Nota (nama toko, mata uang `Rp`/`₹`/`$`, tarif pajak default, ukuran thermal default `58mm`/`80mm`, **Info Rekening Bank**, footer nota), Profil Saya, dan Ubah Password.
- **Kanan (khusus `Owner`):**
  - **Backup & Export Database (`/api/admin/backup`):** filter **`Per Bulan`**, **`Per Tahun`**, atau **`Semua Data`**, export ke **Excel (`.xlsx` multi-sheet)**, **CSV (`.csv` UTF-8 BOM)**, **PDF (`.pdf` laporan)**, **JSON (`.json`)**, dan **SQL Dump (`.sql`)**.
  - **Hapus Data Periode Tertentu (`/api/admin/database`):** cek jumlah data (`Penjualan`, `PO`, `Mutasi Stok`) lalu bersihkan bulan/tahun lama dengan konfirmasi ketik kode (mis. `HAPUS 2026-12`). Data master & akun tetap aman.
  - **Reset Database (Zona Bahaya):** kosongkan transaksi saja atau centang sekaligus master barang/kategori/pelanggan/vendor, dilindungi konfirmasi ketik **`RESET DATABASE`**. Akun login, cabang & pengaturan toko selalu dipertahankan.

### 8. Performa & Pengalaman Pengguna (UX)
- **Navigasi SWR (Stale-While-Revalidate):** pindah tab yang sudah pernah dibuka langsung menampilkan data lama seketika dengan progress bar tipis & badge `Memperbarui...`, lalu diperbarui otomatis setelah data server tiba.
- **Skeleton Khusus per Halaman** saat tab dibuka pertama kali.
- **Scroll Khusus Isi Tabel (`tbody`)** dengan header kolom sticky (`thead`) pada desktop; sidebar & topbar tetap diam.
- **Optimasi Request Server:** `React.cache()` + `Promise.all` di `getAppContext()`, serta pencegahan double `getUser()` di middleware saat access token masih segar.
- **Mobile Friendly:** floating pill bottom nav + drawer **Lainnya** sehingga seluruh menu dapat diakses dari HP.

---

## Hak Akses (Role-Based Access Control)

| Menu | `owner` | `admin` | `kasir` | `gudang` |
| --- | :---: | :---: | :---: | :---: |
| Dashboard | Ya | Ya | Ya | Stok |
| Kasir (POS), Buat Nota, Pelunasan Nota | Ya | Ya | Ya | - |
| Manajemen Barang | Ya | Ya | Lihat | Ya |
| Input Barang, Kelola Kategori, PO, Vendors | Ya | Ya | - | Ya |
| Penjualan | Ya (bisa Void) | Ya (bisa Void) | Lihat & Cetak | - |
| Pelanggan | Ya | Ya | Ya | - |
| Cabang | Ya (CRUD) | Lihat | - | - |
| User & Karyawan | Ya | Ya (cabang sendiri, non-owner) | - | - |
| Pengaturan Toko | Ya | Ya | Profil & Password | Profil & Password |
| Backup, Hapus Periode & Reset Database | Ya | - | - | - |

---

## Struktur Folder

```text
cashier-inventory/
├── public/
│   ├── favicon.png                 # Favicon gear + petir IN-TECH
│   └── logo-in-tech.png            # Logo horizontal IN-TECH
├── docs/prototype/                 # File prototipe HTML awal
├── supabase/
│   ├── migrations/
│   │   ├── 0001_schema.sql         # Tabel, index, sequence, bucket storage
│   │   ├── 0002_rpc_functions.sql  # Auth helpers & RPC atomik
│   │   ├── 0003_rls_policies.sql   # Row Level Security semua tabel
│   │   └── 0004_tempo_invoice.sql  # Nota tempo, order_payments, settle_tempo_order, bank_info
│   ├── seed.sql                    # Data awal demo
│   └── full_setup.sql              # Gabungan 0001–0004 + seed (1x copy-paste)
├── src/
│   ├── app/
│   │   ├── icon.png                # App Router favicon
│   │   ├── (auth)/login/           # Halaman login
│   │   ├── (dashboard)/            # Seluruh halaman terproteksi
│   │   │   ├── page.tsx            # Dashboard
│   │   │   ├── pos/                # Kasir (POS)
│   │   │   ├── inventory/          # Manajemen & Input Barang
│   │   │   ├── sales/              # Penjualan & [id]/receipt
│   │   │   ├── receivables/        # Pelunasan Nota / Piutang
│   │   │   ├── receipts/new/       # Buat Nota / Surat Invoice
│   │   │   ├── customers/          # Pelanggan
│   │   │   ├── purchase-orders/    # Purchase Orders
│   │   │   ├── vendors/            # Vendors
│   │   │   ├── branches/           # Cabang
│   │   │   ├── users/              # User & Karyawan
│   │   │   └── settings/           # Pengaturan & Manajemen Database
│   │   ├── api/admin/
│   │   │   ├── users/route.ts      # Server-only kelola akun karyawan
│   │   │   ├── backup/route.ts     # Server-only export backup (owner)
│   │   │   └── database/route.ts   # Server-only hapus periode & reset DB (owner)
│   │   ├── globals.css             # Token tema merah lembut & style print (58mm/80mm/A4)
│   │   └── layout.tsx              # Root layout & title template
│   ├── components/                 # Komponen UI & client per modul
│   ├── lib/
│   │   ├── supabase/               # client, server, admin (server-only), middleware
│   │   ├── auth.ts                 # getAppContext() (React.cache) + requireRole
│   │   ├── backup-export.ts        # Generator Excel (.xlsx), CSV, PDF, JSON, SQL
│   │   ├── format.ts               # Formatter uang, tanggal, CSV, ribuan bertitik
│   │   ├── nav.ts                  # Konfigurasi navigasi, judul header & tab bar
│   │   ├── receipt.ts              # Helper WA otomatis, teks nota & overdue
│   │   ├── terbilang.ts            # Konversi angka ke kalimat rupiah Indonesia
│   │   └── validators/             # Schema validasi Zod
│   ├── types/database.ts           # Tipe TypeScript database
│   └── middleware.ts               # Proteksi route & refresh cookie auth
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
> - `.env.local` otomatis diabaikan oleh `.gitignore`.

### 3. Setup Database Supabase
Buka **Supabase Dashboard → SQL Editor → New Query**:
- **Project baru (1x copy-paste):** jalankan seluruh isi `supabase/full_setup.sql`.
- **Urutan terpisah:** `0001_schema.sql` → `0002_rpc_functions.sql` → `0003_rls_policies.sql` → `0004_tempo_invoice.sql` → `seed.sql` *(opsional)*.
- **Upgrade dari versi lama (tanpa 0004):** cukup jalankan `supabase/migrations/0004_tempo_invoice.sql`.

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
Buka URL lokal yang tampil di terminal (default `http://localhost:3000`, atau port berikutnya bila `3000` sedang dipakai).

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
6. Jika `service_role` key sebelumnya sempat dibagikan saat pengembangan, **rotate** key tersebut di Supabase dan perbarui nilainya di Vercel.
