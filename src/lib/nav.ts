import type { UserRole } from "@/types/database";

export interface NavItem {
  label: string;
  href: string;
  icon:
    | "dashboard"
    | "pos"
    | "inventory"
    | "catalog"
    | "inventory-new"
    | "sales"
    | "receivables"
    | "receipts-new"
    | "quotations"
    | "customers"
    | "purchase-orders"
    | "vendors"
    | "branches"
    | "users"
    | "payroll"
    | "settings";
  roles: UserRole[];
  group: number;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: "dashboard", roles: ["owner", "admin", "kasir", "gudang"], group: 1 },
  { label: "Kasir (POS)", href: "/pos", icon: "pos", roles: ["owner", "admin", "kasir"], group: 1 },
  { label: "Manajemen Barang", href: "/inventory", icon: "inventory", roles: ["owner", "admin", "kasir", "gudang"], group: 2 },
  { label: "Katalog", href: "/catalog", icon: "catalog", roles: ["owner", "admin", "kasir", "gudang"], group: 2 },
  { label: "Input Barang", href: "/inventory/new", icon: "inventory-new", roles: ["owner", "admin", "gudang"], group: 2 },
  { label: "Penjualan", href: "/sales", icon: "sales", roles: ["owner", "admin", "kasir"], group: 3 },
  { label: "Pelunasan Nota", href: "/receivables", icon: "receivables", roles: ["owner", "admin", "kasir"], group: 3 },
  { label: "Buat Nota", href: "/receipts/new", icon: "receipts-new", roles: ["owner", "admin", "kasir"], group: 3 },
  { label: "Penawaran", href: "/quotations", icon: "quotations", roles: ["owner", "admin", "kasir"], group: 3 },
  { label: "Pelanggan", href: "/customers", icon: "customers", roles: ["owner", "admin", "kasir"], group: 3 },
  { label: "Purchase Orders", href: "/purchase-orders", icon: "purchase-orders", roles: ["owner", "admin", "gudang"], group: 4 },
  { label: "Vendors", href: "/vendors", icon: "vendors", roles: ["owner", "admin", "gudang"], group: 4 },
  { label: "Cabang", href: "/branches", icon: "branches", roles: ["owner", "admin"], group: 5 },
  { label: "User & Karyawan", href: "/users", icon: "users", roles: ["owner", "admin"], group: 5 },
  { label: "Gaji", href: "/payroll", icon: "payroll", roles: ["owner"], group: 5 },
  { label: "Pengaturan", href: "/settings", icon: "settings", roles: ["owner", "admin", "kasir", "gudang"], group: 6 },
];

export const PAGE_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/pos": "Kasir (POS)",
  "/inventory": "Manajemen Barang",
  "/catalog": "Katalog & Pricelist",
  "/inventory/new": "Input Barang Baru",
  "/sales": "Riwayat Penjualan",
  "/receivables": "Pelunasan Nota",
  "/receipts/new": "Buat Nota",
  "/quotations": "Penawaran Harga",
  "/quotations/new": "Buat Surat Penawaran",
  "/customers": "Pelanggan",
  "/purchase-orders": "Purchase Orders",
  "/vendors": "Vendors",
  "/branches": "Manajemen Cabang",
  "/users": "User & Karyawan",
  "/payroll": "Gaji Karyawan",
  "/settings": "Pengaturan",
};

export const TAB_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/pos": "POS",
  "/inventory": "Manajemen Barang",
  "/catalog": "Katalog",
  "/inventory/new": "Input Barang",
  "/sales": "Penjualan",
  "/receivables": "Pelunasan Nota",
  "/receipts/new": "Buat Nota",
  "/quotations": "Penawaran",
  "/quotations/new": "Buat Penawaran",
  "/customers": "Pelanggan",
  "/purchase-orders": "Purchase Orders",
  "/vendors": "Vendors",
  "/branches": "Cabang",
  "/users": "User & Karyawan",
  "/payroll": "Gaji",
  "/settings": "Pengaturan",
};
