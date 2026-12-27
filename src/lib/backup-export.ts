"use client";

import { fmtMoney, formatDateTime, PAYMENT_LABELS, toCsvValue } from "@/lib/format";
import type { CurrencySymbol } from "@/types/database";

export interface BackupSnapshot {
  meta: {
    app: string;
    exportedAt: string;
    mode: string;
    periodLabel: string;
    storeName: string;
    currency: CurrencySymbol;
  };
  tables: Record<string, Record<string, unknown>[]>;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "object") {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

/**
 * Netralkan potensi CSV/Excel Formula Injection (=, +, -, @, tab, CR).
 */
function sanitizeFormulaValue(val: unknown): unknown {
  if (typeof val !== "string") return val;
  if (/^[=+\-@\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

export async function downloadBackupExcel(snapshot: BackupSnapshot) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const orders = snapshot.tables.sales_orders ?? [];
  const totalSales = orders
    .filter((o) => o.status !== "void")
    .reduce((s, o) => s + Number(o.grand_total || 0), 0);
  const totalProfit = orders
    .filter((o) => o.status !== "void")
    .reduce((s, o) => s + Number(o.total_profit || 0), 0);
  const poList = snapshot.tables.purchase_orders ?? [];
  const totalPo = poList.reduce((s, p) => s + Number(p.total_cost || 0), 0);

  const summaryRows = [
    { Keterangan: "Aplikasi", Nilai: snapshot.meta.app },
    { Keterangan: "Nama Toko", Nilai: snapshot.meta.storeName },
    { Keterangan: "Periode Backup", Nilai: snapshot.meta.periodLabel },
    { Keterangan: "Waktu Export", Nilai: formatDateTime(snapshot.meta.exportedAt) },
    { Keterangan: "Jumlah Transaksi Penjualan", Nilai: orders.length },
    { Keterangan: "Total Omzet (Non-Void)", Nilai: totalSales },
    { Keterangan: "Estimasi Profit (Non-Void)", Nilai: totalProfit },
    { Keterangan: "Jumlah Purchase Order", Nilai: poList.length },
    { Keterangan: "Total Pembelian (PO)", Nilai: totalPo },
    { Keterangan: "Jumlah Produk Master", Nilai: (snapshot.tables.products ?? []).length },
    { Keterangan: "Jumlah Pelanggan", Nilai: (snapshot.tables.customers ?? []).length },
    { Keterangan: "Jumlah Vendor", Nilai: (snapshot.tables.vendors ?? []).length },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Ringkasan");

  const sheetMap: Array<[string, string]> = [
    ["sales_orders", "Penjualan"],
    ["sales_order_items", "Detail_Item"],
    ["order_payments", "Pembayaran_Tempo"],
    ["purchase_orders", "Purchase_Orders"],
    ["purchase_order_items", "Detail_PO"],
    ["quotations", "Penawaran"],
    ["quotation_items", "Detail_Penawaran"],
    ["payroll_records", "Slip_Gaji"],
    ["payroll_items", "Detail_Gaji_Project"],
    ["employee_salary_configs", "Rekening_Karyawan"],
    ["stock_movements", "Mutasi_Stok"],
    ["products", "Master_Produk"],
    ["branch_stocks", "Stok_Cabang"],
    ["categories", "Kategori"],
    ["customers", "Pelanggan"],
    ["vendors", "Vendor"],
    ["branches", "Cabang"],
  ];

  for (const [key, sheetName] of sheetMap) {
    const rawRows = snapshot.tables[key] ?? [];
    const safeRows = rawRows.map((row) =>
      Object.fromEntries(Object.entries(row).map(([k, v]) => [k, sanitizeFormulaValue(v)]))
    );
    const ws = XLSX.utils.json_to_sheet(safeRows.length ? safeRows : [{ info: "Kosong" }]);
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  }

  XLSX.writeFile(wb, `backup-cashierpro-${snapshot.meta.periodLabel}.xlsx`);
}

export function downloadBackupCsv(snapshot: BackupSnapshot) {
  const orders = snapshot.tables.sales_orders ?? [];
  const header = [
    "No. Nota",
    "Tanggal",
    "Pelanggan",
    "Kasir",
    "Metode",
    "Status Bayar",
    "Jatuh Tempo",
    "Subtotal",
    "Diskon",
    "Pajak",
    "Grand Total",
    "Terbayar",
    "Profit",
    "Status Order",
  ];
  const rows = orders.map((o) => [
    o.invoice_number,
    o.created_at,
    o.customer_name_snapshot,
    o.cashier_name_snapshot,
    PAYMENT_LABELS[String(o.payment_method)] ?? o.payment_method,
    o.payment_status ?? "paid",
    o.due_date ?? "",
    o.sub_total,
    o.discount_total,
    o.tax_total,
    o.grand_total,
    o.amount_paid,
    o.total_profit,
    o.status,
  ]);
  // BOM agar Microsoft Excel Indonesia membuka UTF-8 dengan rapi & aman dari formula injection
  const csv =
    "\uFEFF" +
    [header, ...rows]
      .map((r) => r.map((v) => toCsvValue(sanitizeFormulaValue(v))).join(","))
      .join("\n");
  triggerDownload(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    `backup-penjualan-${snapshot.meta.periodLabel}.csv`
  );
}

export async function downloadBackupPdf(snapshot: BackupSnapshot) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const cur = snapshot.meta.currency;
  const orders = (snapshot.tables.sales_orders ?? []).filter((o) => o.status !== "void");
  const totalSales = orders.reduce((s, o) => s + Number(o.grand_total || 0), 0);
  const totalProfit = orders.reduce((s, o) => s + Number(o.total_profit || 0), 0);
  const totalUnpaid = orders.reduce((s, o) => {
    const rem =
      o.payment_status && o.payment_status !== "paid"
        ? Math.max(0, Number(o.grand_total || 0) - Number(o.amount_paid || 0))
        : 0;
    return s + rem;
  }, 0);
  const products = snapshot.tables.products ?? [];

  doc.setFontSize(16);
  doc.setTextColor(150, 48, 54);
  doc.text(`LAPORAN & BACKUP — ${snapshot.meta.storeName.toUpperCase()}`, 14, 18);

  doc.setFontSize(9.5);
  doc.setTextColor(80, 80, 80);
  doc.text(`Periode: ${snapshot.meta.periodLabel}`, 14, 24);
  doc.text(`Tanggal Export: ${formatDateTime(snapshot.meta.exportedAt)}`, 14, 29);

  autoTable(doc, {
    startY: 34,
    head: [["Ringkasan", "Nilai"]],
    body: [
      ["Jumlah Transaksi (Selesai)", String(orders.length)],
      ["Total Penjualan", fmtMoney(totalSales, cur)],
      ["Estimasi Profit", fmtMoney(totalProfit, cur)],
      ["Sisa Piutang (Tempo)", fmtMoney(totalUnpaid, cur)],
      ["Jumlah Master Produk", String(products.length)],
      ["Jumlah Pelanggan", String((snapshot.tables.customers ?? []).length)],
    ],
    headStyles: { fillColor: [201, 76, 82] },
    styles: { fontSize: 9 },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 80;

  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text("Daftar Transaksi Penjualan", 14, afterSummaryY + 10);

  autoTable(doc, {
    startY: afterSummaryY + 13,
    head: [["No. Nota", "Tanggal", "Pelanggan", "Metode", "Status", "Total"]],
    body: orders.length
      ? orders.map((o) => [
          String(o.invoice_number ?? ""),
          formatDateTime(String(o.created_at ?? "")),
          String(o.customer_name_snapshot ?? ""),
          PAYMENT_LABELS[String(o.payment_method)] ?? String(o.payment_method ?? ""),
          String(o.payment_status ?? "paid").toUpperCase(),
          fmtMoney(Number(o.grand_total || 0), cur),
        ])
      : [["-", "-", "Tidak ada transaksi pada periode ini", "-", "-", "-"]],
    headStyles: { fillColor: [71, 85, 105] },
    styles: { fontSize: 7.5 },
  });

  doc.save(`backup-laporan-${snapshot.meta.periodLabel}.pdf`);
}

export function downloadBackupJson(snapshot: BackupSnapshot) {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  triggerDownload(blob, `backup-database-${snapshot.meta.periodLabel}.json`);
}

export function downloadBackupSql(snapshot: BackupSnapshot) {
  const orderedTables = [
    "branches",
    "store_settings",
    "categories",
    "products",
    "branch_stocks",
    "customers",
    "vendors",
    "sales_orders",
    "sales_order_items",
    "order_payments",
    "purchase_orders",
    "purchase_order_items",
    "quotations",
    "quotation_items",
    "employee_salary_configs",
    "payroll_records",
    "payroll_items",
    "stock_movements",
  ];

  const lines: string[] = [
    `-- CashierPro-POS Database Backup`,
    `-- Store: ${snapshot.meta.storeName}`,
    `-- Period: ${snapshot.meta.periodLabel}`,
    `-- Exported At: ${snapshot.meta.exportedAt}`,
    ``,
  ];

  for (const tbl of orderedTables) {
    const rows = snapshot.tables[tbl] ?? [];
    if (!rows.length) continue;
    lines.push(`-- Table: public.${tbl} (${rows.length} rows)`);
    for (const row of rows) {
      const cols = Object.keys(row);
      const vals = cols.map((c) => sqlLiteral(row[c]));
      lines.push(
        `insert into public.${tbl} (${cols.join(", ")}) values (${vals.join(", ")}) on conflict do nothing;`
      );
    }
    lines.push(``);
  }

  triggerDownload(
    new Blob([lines.join("\n")], { type: "text/sql;charset=utf-8" }),
    `backup-database-${snapshot.meta.periodLabel}.sql`
  );
}
