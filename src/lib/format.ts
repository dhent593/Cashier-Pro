import type { CurrencySymbol, UserRole } from "@/types/database";

export function fmtMoney(val: number | string | null | undefined, currency: CurrencySymbol = "Rp"): string {
  const num = Number(val) || 0;
  if (currency === "Rp") {
    return "Rp " + Math.round(num).toLocaleString("id-ID");
  }
  if (currency === "₹") {
    return "₹ " + num.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }
  return "$ " + num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtCompact(val: number | string | null | undefined, currency: CurrencySymbol = "Rp"): string {
  const num = Number(val) || 0;
  if (currency === "Rp") {
    if (Math.abs(num) >= 1_000_000_000_000) return `Rp ${(num / 1_000_000_000_000).toFixed(1)} T`;
    if (Math.abs(num) >= 1_000_000_000) return `Rp ${(num / 1_000_000_000).toFixed(1)} M`;
    if (Math.abs(num) >= 1_000_000) {
      const jt = num / 1_000_000;
      return `Rp ${Number.isInteger(jt) ? jt : jt.toFixed(1).replace(".", ",")} Jt`;
    }
    if (Math.abs(num) >= 1_000) return `Rp ${Math.round(num / 1_000)} Rb`;
    return fmtMoney(num, currency);
  }
  if (Math.abs(num) >= 1_000_000_000) return `${currency} ${(num / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(num) >= 1_000_000) return `${currency} ${(num / 1_000_000).toFixed(2)}M`;
  if (Math.abs(num) >= 1_000) return `${currency} ${(num / 1_000).toFixed(1)}K`;
  return fmtMoney(num, currency);
}

export function formatDate(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Owner",
  admin: "Admin",
  kasir: "Kasir",
  gudang: "Gudang",
};

export const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  transfer: "Transfer",
  qris: "QRIS",
  tempo: "Tempo",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: "Lunas",
  partial: "DP / Sebagian",
  unpaid: "Belum Lunas",
};

export const MOVEMENT_LABELS: Record<string, string> = {
  initial: "Stok Awal",
  sale: "Penjualan",
  void_return: "Retur Void",
  purchase: "Restock PO",
  adjustment: "Penyesuaian",
  transfer_in: "Transfer Masuk",
  transfer_out: "Transfer Keluar",
};

export function toCsvValue(value: unknown): string {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Format input angka mentah menjadi format ribuan bertitik Indonesia (100000 -> "100.000").
 */
export function formatThousandInput(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  const cleaned = digits.replace(/^0+(?=\d)/, "");
  return Number(cleaned).toLocaleString("id-ID");
}

export function parseThousandInput(value: string): number {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

/**
 * Sanitasi input angka desimal (mis. jumlah hari kerja: "1.5" atau "2").
 * Menghilangkan nol di depan kecuali "0.x", mendukung koma sebagai desimal.
 */
export function sanitizeDecimalInput(value: string): string {
  const normalized = value.replace(",", ".").replace(/[^0-9.]/g, "");
  const parts = normalized.split(".");
  const intRaw = parts[0] ?? "";
  const intPart = intRaw.replace(/^0+(?=\d)/, "");
  if (parts.length > 1) {
    const decPart = parts.slice(1).join("").slice(0, 2);
    return `${intPart || "0"}.${decPart}`;
  }
  return intPart;
}

export function parseDecimalInput(value: string): number {
  const cleaned = sanitizeDecimalInput(value);
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function formatDays(days: number): string {
  const n = Number(days) || 0;
  return Number.isInteger(n) ? String(n) : n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

export const QUOTATION_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  sent: "Terkirim",
  approved: "Disetujui",
  rejected: "Ditolak",
  converted: "Jadi Nota",
};

export const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
