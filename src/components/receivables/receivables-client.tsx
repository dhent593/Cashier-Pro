"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  History,
  MessageCircle,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import {
  fmtCompact,
  fmtMoney,
  formatDate,
  PAYMENT_STATUS_LABELS,
} from "@/lib/format";
import {
  buildReminderWaUrl,
  getDaysUntilDue,
  getOrderRemaining,
  isOrderOverdue,
} from "@/lib/receipt";
import { KpiCard } from "@/components/ui/kpi-card";
import { SettlePaymentModal } from "@/components/receivables/settle-payment-modal";
import type { PaymentStatus, SalesOrder, StoreSettings } from "@/types/database";

interface ReceivablesClientProps {
  initialOrders: SalesOrder[];
  collectedThisMonth: number;
  settings: StoreSettings;
  activeBranchName: string;
}

type ViewTab = "invoices" | "customers";
type StatusFilter = "open" | "overdue" | "partial" | "unpaid" | "paid";

export function ReceivablesClient({
  initialOrders,
  collectedThisMonth: initialCollected,
  settings,
  activeBranchName,
}: ReceivablesClientProps) {
  const currency = settings.currency;
  const [orders, setOrders] = useState<SalesOrder[]>(initialOrders);
  const [collectedThisMonth, setCollectedThisMonth] = useState(initialCollected);

  const [tab, setTab] = useState<ViewTab>("invoices");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [search, setSearch] = useState("");
  const [settleTarget, setSettleTarget] = useState<SalesOrder | null>(null);

  const kpis = useMemo(() => {
    const activeOpen = orders.filter(
      (o) => o.status !== "void" && o.payment_status !== "paid"
    );
    const totalReceivable = activeOpen.reduce((s, o) => s + getOrderRemaining(o), 0);
    const overdueOrders = activeOpen.filter((o) => isOrderOverdue(o));
    const overdueTotal = overdueOrders.reduce((s, o) => s + getOrderRemaining(o), 0);
    return {
      totalReceivable,
      openCount: activeOpen.length,
      overdueCount: overdueOrders.length,
      overdueTotal,
    };
  }, [orders]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.status === "void") return false;
      const st = o.payment_status ?? "paid";
      if (statusFilter === "open" && st === "paid") return false;
      if (statusFilter === "overdue" && !isOrderOverdue(o)) return false;
      if (statusFilter === "partial" && st !== "partial") return false;
      if (statusFilter === "unpaid" && st !== "unpaid") return false;
      if (statusFilter === "paid" && st !== "paid") return false;

      if (!q) return true;
      return (
        o.invoice_number.toLowerCase().includes(q) ||
        o.customer_name_snapshot.toLowerCase().includes(q) ||
        (o.customers?.code ?? "").toLowerCase().includes(q) ||
        (o.customers?.phone ?? "").toLowerCase().includes(q) ||
        (o.customers?.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const customerGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        code: string;
        phone: string;
        email: string;
        count: number;
        totalRemaining: number;
        nearestDue: string | null;
        hasOverdue: boolean;
      }
    >();

    for (const o of orders) {
      if (o.status === "void" || o.payment_status === "paid") continue;
      const rem = getOrderRemaining(o);
      if (rem <= 0) continue;

      const key = o.customer_id ?? `name:${o.customer_name_snapshot}`;
      const prev = map.get(key) ?? {
        key,
        name: o.customer_name_snapshot,
        code: o.customers?.code ?? "-",
        phone: o.customers?.phone ?? "",
        email: o.customers?.email ?? "",
        count: 0,
        totalRemaining: 0,
        nearestDue: null,
        hasOverdue: false,
      };
      prev.count += 1;
      prev.totalRemaining += rem;
      if (o.due_date && (!prev.nearestDue || o.due_date < prev.nearestDue)) {
        prev.nearestDue = o.due_date;
      }
      if (isOrderOverdue(o)) prev.hasOverdue = true;
      map.set(key, prev);
    }

    return Array.from(map.values())
      .filter((g) => {
        if (!q) return true;
        return (
          g.name.toLowerCase().includes(q) ||
          g.code.toLowerCase().includes(q) ||
          g.phone.toLowerCase().includes(q) ||
          g.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.totalRemaining - a.totalRemaining);
  }, [orders, search]);

  const handleSettled = (updated: {
    order_id: string;
    amount_paid: number;
    payment_status: PaymentStatus;
  }) => {
    const oldOrder = orders.find((o) => o.id === updated.order_id);
    if (oldOrder) {
      const delta = Math.max(0, updated.amount_paid - Number(oldOrder.amount_paid || 0));
      setCollectedThisMonth((prev) => prev + delta);
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id === updated.order_id
          ? {
              ...o,
              amount_paid: updated.amount_paid,
              payment_status: updated.payment_status,
              paid_at:
                updated.payment_status === "paid" ? new Date().toISOString() : o.paid_at,
            }
          : o
      )
    );
  };

  return (
    <div className="flex flex-col gap-5 md:h-full md:min-h-0 fade-in">
      {/* KPI Piutang */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        <KpiCard
          label="Total Piutang Aktif"
          value={fmtCompact(kpis.totalReceivable, currency)}
          title={fmtMoney(kpis.totalReceivable, currency)}
          subLabel={`Sisa tagihan (${activeBranchName})`}
          icon={Wallet}
        />
        <KpiCard
          label="Nota Belum Lunas"
          value={`#${kpis.openCount}`}
          subLabel="Tempo terbuka & DP"
          icon={Clock}
        />
        <KpiCard
          label="Jatuh Tempo (Overdue)"
          value={`#${kpis.overdueCount}`}
          title={fmtMoney(kpis.overdueTotal, currency)}
          subLabel={fmtCompact(kpis.overdueTotal, currency)}
          icon={AlertCircle}
        />
        <KpiCard
          label="Tertagih Bulan Ini"
          value={fmtCompact(collectedThisMonth, currency)}
          title={fmtMoney(collectedThisMonth, currency)}
          subLabel="Pembayaran masuk"
          icon={CheckCircle2}
        />
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl shadow-card p-4 sm:p-5 flex-1 min-h-0 flex flex-col gap-4">
        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
          <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
            {/* Toggle View Mode */}
            <div className="relative inline-grid grid-cols-2 rounded-xl bg-slate-100 p-1 shrink-0 w-fit">
              <span
                className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)] rounded-lg bg-white shadow-sm transition-transform duration-200"
                style={{ transform: `translateX(${tab === "invoices" ? 0 : 100}%)` }}
              />
              <button
                type="button"
                onClick={() => setTab("invoices")}
                className={`relative z-10 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  tab === "invoices" ? "text-brand-active" : "text-slate-500"
                }`}
              >
                Daftar Nota
              </button>
              <button
                type="button"
                onClick={() => setTab("customers")}
                className={`relative z-10 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center gap-1 transition ${
                  tab === "customers" ? "text-brand-active" : "text-slate-500"
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Per Pelanggan
              </button>
            </div>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari no. nota, nama, kode, no. HP, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
          </div>

          {tab === "invoices" && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white shrink-0"
            >
              <option value="open">Belum Lunas & Sebagian</option>
              <option value="overdue">Jatuh Tempo (Overdue)</option>
              <option value="unpaid">Belum Bayar (DP 0)</option>
              <option value="partial">DP / Sebagian</option>
              <option value="paid">Sudah Lunas</option>
            </select>
          )}
        </div>

        {/* Table Area (scroll hanya di tbody) */}
        <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
          {tab === "invoices" ? (
            <table className="w-full text-left border-collapse min-w-[860px]">
              <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
                <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">No. Nota</th>
                  <th className="py-3 px-3">Pelanggan</th>
                  <th className="py-3 px-3">Tgl Terbit</th>
                  <th className="py-3 px-3">Jatuh Tempo</th>
                  <th className="py-3 px-3 text-right">Total</th>
                  <th className="py-3 px-3 text-right">Terbayar</th>
                  <th className="py-3 px-3 text-right">Sisa Tagihan</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredInvoices.length ? (
                  filteredInvoices.map((o) => {
                    const st = o.payment_status ?? "paid";
                    const remaining = getOrderRemaining(o);
                    const overdue = isOrderOverdue(o);
                    const daysLeft = getDaysUntilDue(o.due_date);

                    return (
                      <tr key={o.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-3 font-mono text-xs font-semibold text-brand-active">
                          {o.invoice_number}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-800">
                            {o.customer_name_snapshot}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {[o.customers?.code, o.customers?.phone]
                              .filter(Boolean)
                              .join(" · ") || "-"}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-500">
                          {formatDate(o.created_at)}
                        </td>
                        <td className="py-3 px-3 text-xs">
                          {o.due_date ? (
                            <div className="space-y-0.5">
                              <span
                                className={`font-semibold ${
                                  overdue
                                    ? "text-red-600"
                                    : st !== "paid" && daysLeft !== null && daysLeft <= 3
                                    ? "text-amber-600"
                                    : "text-slate-700"
                                }`}
                              >
                                {formatDate(o.due_date)}
                              </span>
                              {st !== "paid" && daysLeft !== null && (
                                <div
                                  className={`text-[10px] font-bold ${
                                    overdue
                                      ? "text-red-500"
                                      : daysLeft <= 3
                                      ? "text-amber-600"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {overdue
                                    ? `Lewat ${Math.abs(daysLeft)} hari`
                                    : daysLeft === 0
                                    ? "Hari ini"
                                    : `${daysLeft} hari lagi`}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right text-xs text-slate-600">
                          {fmtMoney(o.grand_total, currency)}
                        </td>
                        <td className="py-3 px-3 text-right text-xs font-semibold text-emerald-700">
                          {fmtMoney(o.amount_paid, currency)}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-red-600">
                          {fmtMoney(remaining, currency)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              st === "paid"
                                ? "bg-emerald-50 text-emerald-700"
                                : st === "partial"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-red-50 text-red-600"
                            }`}
                          >
                            {PAYMENT_STATUS_LABELS[st] ?? st}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {st !== "paid" ? (
                              <button
                                type="button"
                                onClick={() => setSettleTarget(o)}
                                className="px-2.5 py-1.5 rounded-lg bg-brand hover:bg-brand-dark text-white text-[11px] font-bold transition"
                              >
                                Lunasi
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSettleTarget(o)}
                                title="Lihat Riwayat Pembayaran"
                                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 inline-flex items-center justify-center"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <Link
                              href={`/sales/${o.id}/receipt?format=a4`}
                              title="Lihat Surat / Invoice A4"
                              className="w-8 h-8 rounded-lg hover:bg-brand-light text-slate-500 hover:text-brand-active inline-flex items-center justify-center"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </Link>
                            {st !== "paid" && (
                              <a
                                href={buildReminderWaUrl(o, settings, o.customers?.phone)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Tagih via WhatsApp"
                                className="w-8 h-8 rounded-lg hover:bg-emerald-50 text-emerald-600 inline-flex items-center justify-center"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400 text-sm">
                      Tidak ada nota tempo pada filter ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
                <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">Kode</th>
                  <th className="py-3 px-3">Nama Pelanggan</th>
                  <th className="py-3 px-3">Kontak</th>
                  <th className="py-3 px-3 text-center">Nota Aktif</th>
                  <th className="py-3 px-3">Jatuh Tempo Terdekat</th>
                  <th className="py-3 px-3 text-right">Total Sisa Piutang</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {customerGroups.length ? (
                  customerGroups.map((g) => (
                    <tr key={g.key} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3 font-mono text-xs text-slate-500">
                        {g.code}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-800">{g.name}</td>
                      <td className="py-3 px-3 text-xs text-slate-500">
                        {[g.phone, g.email].filter(Boolean).join(" · ") || "-"}
                      </td>
                      <td className="py-3 px-3 text-center font-bold">{g.count}</td>
                      <td className="py-3 px-3 text-xs">
                        {g.nearestDue ? (
                          <span
                            className={`font-semibold ${
                              g.hasOverdue ? "text-red-600" : "text-slate-700"
                            }`}
                          >
                            {formatDate(g.nearestDue)}
                            {g.hasOverdue && " (Overdue)"}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-extrabold text-red-600">
                        {fmtMoney(g.totalRemaining, currency)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSearch(g.name);
                            setStatusFilter("open");
                            setTab("invoices");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-brand-light hover:bg-brand text-brand-active hover:text-white text-xs font-semibold transition"
                        >
                          Lihat Nota
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                      Tidak ada pelanggan dengan piutang aktif.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <SettlePaymentModal
        open={Boolean(settleTarget)}
        order={settleTarget}
        currency={currency}
        onClose={() => setSettleTarget(null)}
        onSettled={handleSettled}
      />
    </div>
  );
}
