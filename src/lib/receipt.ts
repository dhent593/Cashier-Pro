import { fmtMoney, formatDate, formatDateTime, PAYMENT_LABELS } from "@/lib/format";
import type { SalesOrder, SalesOrderItem, StoreSettings } from "@/types/database";

/**
 * Normalisasi nomor HP Indonesia ke format internasional WhatsApp (628...).
 * Contoh: "0856-7890-1234" -> "6285678901234", "+62812..." -> "62812..."
 */
export function normalizeWaPhone(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits || digits.length < 8) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

export function getOrderRemaining(order: Pick<SalesOrder, "grand_total" | "amount_paid" | "payment_status">): number {
  if (order.payment_status === "paid") return 0;
  return Math.max(0, Number(order.grand_total || 0) - Number(order.amount_paid || 0));
}

export function isOrderOverdue(order: Pick<SalesOrder, "payment_status" | "due_date" | "status">): boolean {
  if (order.status === "void" || order.payment_status === "paid" || !order.due_date) {
    return false;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${order.due_date}T00:00:00`);
  return due.getTime() < today.getTime();
}

export function getDaysUntilDue(dueDate?: string | null): number | null {
  if (!dueDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  return Math.round((due.getTime() - today.getTime()) / 86400000);
}

export function buildReceiptText(
  order: SalesOrder,
  items: SalesOrderItem[],
  settings: StoreSettings
): string {
  const currency = settings.currency;
  const branch = order.branches;
  const isTempo = order.payment_method === "tempo";
  const remaining = getOrderRemaining(order);

  const lines = [
    `*${settings.store_name}*`,
    branch ? branch.name : "",
    `No. Nota: ${order.invoice_number}`,
    `Tanggal: ${formatDateTime(order.created_at)}`,
    `Pelanggan: ${order.customer_name_snapshot}`,
    `Pembayaran: ${PAYMENT_LABELS[order.payment_method] ?? order.payment_method}`,
    isTempo && order.due_date
      ? `Jatuh Tempo: ${formatDate(order.due_date)}${order.due_days != null ? ` (${order.due_days} hari)` : ""}`
      : "",
    "----------------",
    ...items.map(
      (it) =>
        `${it.product_name_snapshot} (${it.qty}x ${fmtMoney(it.unit_price, currency)}${
          it.discount_per_unit > 0 ? ` -${fmtMoney(it.discount_per_unit, currency)}` : ""
        }) = ${fmtMoney(it.line_total, currency)}`
    ),
    "----------------",
    order.discount_total > 0 ? `Diskon: -${fmtMoney(order.discount_total, currency)}` : "",
    order.tax_total > 0 ? `Pajak: ${fmtMoney(order.tax_total, currency)}` : "",
    `*TOTAL: ${fmtMoney(order.grand_total, currency)}*`,
  ];

  if (isTempo) {
    lines.push(`Sudah Dibayar / DP: ${fmtMoney(order.amount_paid, currency)}`);
    lines.push(
      remaining > 0
        ? `*SISA TAGIHAN: ${fmtMoney(remaining, currency)}*`
        : "Status: *LUNAS*"
    );
    if (remaining > 0 && settings.bank_info) {
      lines.push("", `Info Pembayaran:`, settings.bank_info);
    }
  } else {
    lines.push(
      `Bayar (${PAYMENT_LABELS[order.payment_method] ?? order.payment_method}): ${fmtMoney(
        order.amount_paid,
        currency
      )}`
    );
    lines.push(`Kembali: ${fmtMoney(order.change_amount, currency)}`);
  }

  if (order.notes) {
    lines.push(`Catatan: ${order.notes}`);
  }
  if (settings.receipt_footer) {
    lines.push("", settings.receipt_footer);
  }

  return lines.filter(Boolean).join("\n");
}

export function buildReceiptWaUrl(
  order: SalesOrder,
  items: SalesOrderItem[],
  settings: StoreSettings,
  customerPhone?: string | null
): string {
  const phone = normalizeWaPhone(customerPhone ?? order.customers?.phone);
  const text = encodeURIComponent(buildReceiptText(order, items, settings));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

export function buildReminderWaUrl(
  order: SalesOrder,
  settings: StoreSettings,
  customerPhone?: string | null
): string {
  const currency = settings.currency;
  const remaining = getOrderRemaining(order);
  const overdue = isOrderOverdue(order);
  const phone = normalizeWaPhone(customerPhone ?? order.customers?.phone);

  const lines = [
    `Halo *${order.customer_name_snapshot}*,`,
    "",
    overdue
      ? `Mengingatkan tagihan invoice dari *${settings.store_name}* berikut telah melewati jatuh tempo:`
      : `Mengingatkan mengenai tagihan invoice tempo dari *${settings.store_name}* berikut:`,
    `No. Nota: *${order.invoice_number}*`,
    `Tanggal Terbit: ${formatDate(order.created_at)}`,
    order.due_date ? `Jatuh Tempo: *${formatDate(order.due_date)}*` : "",
    `Total Tagihan: ${fmtMoney(order.grand_total, currency)}`,
    `Sudah Dibayar / DP: ${fmtMoney(order.amount_paid, currency)}`,
    `*Sisa Tagihan: ${fmtMoney(remaining, currency)}*`,
    settings.bank_info ? `\nPembayaran dapat ditransfer ke:\n${settings.bank_info}` : "",
    "",
    "Terima kasih atas kerja samanya.",
  ];

  const text = encodeURIComponent(lines.filter((l) => l !== undefined).join("\n").trim());
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}
