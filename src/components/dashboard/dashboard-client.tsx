"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Hash,
  LineChart as LineChartIcon,
  PiggyBank,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtCompact, fmtMoney } from "@/lib/format";
import { KpiCard } from "@/components/ui/kpi-card";
import type { CurrencySymbol, UserRole } from "@/types/database";

interface DashboardOrderRow {
  created_at: string;
  grand_total: number;
  total_profit: number;
  manual_profit?: number;
  has_manual_items?: boolean;
}

interface OrderItemRow {
  created_at: string;
  name: string;
  qty: number;
}

interface LowStockRow {
  id: string;
  sku: string;
  name: string;
  stock: number;
  min_stock: number;
}

interface DashboardClientProps {
  orders: DashboardOrderRow[];
  orderItems: OrderItemRow[];
  lowStocks: LowStockRow[];
  receivableSummary?: { count: number; totalRemaining: number; overdueCount: number };
  activeBranchName: string;
  currency: CurrencySymbol;
  role: UserRole;
}

const PIE_COLORS = ["#c94c52", "#64748b", "#963036", "#e08a8e", "#475569"];

export function DashboardClient({
  orders,
  orderItems,
  lowStocks,
  receivableSummary,
  activeBranchName,
  currency,
  role,
}: DashboardClientProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(7);
  const [chartType, setChartType] = useState<"bar" | "line">("bar");

  // Selaraskan cutoff ke awal hari (00:00:00) agar total KPI selalu sama dengan jumlah batang grafik
  const cutoffMs = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (rangeDays - 1));
    return start.getTime();
  }, [rangeDays]);

  const filteredOrders = useMemo(
    () => orders.filter((o) => new Date(o.created_at).getTime() >= cutoffMs),
    [orders, cutoffMs]
  );

  const topProducts = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of orderItems) {
      if (new Date(it.created_at).getTime() < cutoffMs) continue;
      map.set(it.name, (map.get(it.name) ?? 0) + it.qty);
    }
    return Array.from(map.entries())
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [orderItems, cutoffMs]);

  const totalTopQty = useMemo(
    () => topProducts.reduce((s, p) => s + p.qty, 0),
    [topProducts]
  );

  const kpis = useMemo(() => {
    const totalSales = filteredOrders.reduce((s, o) => s + Number(o.grand_total || 0), 0);
    const catalogProfit = filteredOrders.reduce((s, o) => s + Number(o.total_profit || 0), 0);
    const manualProfit = filteredOrders.reduce((s, o) => s + Number(o.manual_profit || 0), 0);
    const hasManual = filteredOrders.some((o) => o.has_manual_items);
    const totalProfit = catalogProfit + manualProfit;
    const count = filteredOrders.length;
    const aov = count > 0 ? totalSales / count : 0;
    return { totalSales, totalProfit, catalogProfit, manualProfit, hasManual, count, aov };
  }, [filteredOrders]);

  // Buat timeline penuh agar transisi 7 / 30 / 90 hari terlihat jelas dan proporsional
  const trendData = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (rangeDays === 90) {
      // 13 bucket mingguan (mencakup penuh 91 hari agar tidak ada transaksi yang terpotong)
      const buckets: { start: number; end: number; label: string; sales: number; count: number }[] = [];
      for (let i = 12; i >= 0; i--) {
        const end = new Date(today.getTime() - i * 7 * 86400000);
        const start = new Date(end.getTime() - 6 * 86400000);
        buckets.push({
          start: start.getTime(),
          end: end.getTime() + 86399999,
          label: end.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }),
          sales: 0,
          count: 0,
        });
      }
      for (const o of filteredOrders) {
        const t = new Date(o.created_at).getTime();
        const b = buckets.find((x) => t >= x.start && t <= x.end);
        if (b) {
          b.sales += Number(o.grand_total || 0);
          b.count += 1;
        }
      }
      return buckets.map((b) => ({
        label: b.label,
        sales: Math.round(b.sales),
        aov: Math.round(b.count > 0 ? b.sales / b.count : 0),
      }));
    }

    // Harian untuk 7 Hari dan 30 Hari
    const dayMap = new Map<string, { label: string; sales: number; count: number }>();
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      dayMap.set(key, {
        label: d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }),
        sales: 0,
        count: 0,
      });
    }

    for (const o of filteredOrders) {
      const d = new Date(o.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const entry = dayMap.get(key);
      if (entry) {
        entry.sales += Number(o.grand_total || 0);
        entry.count += 1;
      }
    }

    return Array.from(dayMap.values()).map((g) => ({
      label: g.label,
      sales: Math.round(g.sales),
      aov: Math.round(g.count > 0 ? g.sales / g.count : 0),
    }));
  }, [filteredOrders, rangeDays]);

  const canSeeSales = ["owner", "admin", "kasir"].includes(role);
  const rangeIndex = rangeDays === 7 ? 0 : rangeDays === 30 ? 1 : 2;

  return (
    <div className="space-y-6 fade-in">
      {/* Header Range Selector dengan sliding pill */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Ringkasan performa cabang:{" "}
            <strong className="text-slate-800">{activeBranchName}</strong>
          </p>
        </div>
        {canSeeSales && (
          <div className="relative inline-grid grid-cols-3 rounded-xl bg-white shadow-sm border border-slate-100 p-1 w-fit">
            <span
              className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-brand shadow-sm transition-transform duration-300 ease-out"
              style={{ transform: `translateX(${rangeIndex * 100}%)` }}
            />
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`relative z-10 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-200 whitespace-nowrap ${
                  rangeDays === d
                    ? "text-white"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {d} Hari
              </button>
            ))}
          </div>
        )}
      </div>

      {/* KPI Grid (re-animate halus saat ganti rentang waktu) */}
      {canSeeSales && (
        <div
          key={`kpi-${rangeDays}`}
          className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 fade-in"
        >
          <KpiCard
            label="Penjualan"
            value={fmtCompact(kpis.totalSales, currency)}
            title={fmtMoney(kpis.totalSales, currency)}
            subLabel={`Total kotor (${rangeDays} hari)`}
            icon={ShoppingBag}
            href="/sales"
          />
          <KpiCard
            label="Jumlah Order"
            value={`#${kpis.count}`}
            subLabel={`Transaksi selesai (${rangeDays} hari)`}
            icon={Hash}
            href="/sales"
          />
          <KpiCard
            label="AOV"
            value={fmtCompact(kpis.aov, currency)}
            title={fmtMoney(kpis.aov, currency)}
            subLabel="Rata-rata per transaksi"
            icon={BarChart3}
            href="/sales"
          />
          <KpiCard
            label="Estimasi Profit"
            value={fmtCompact(kpis.totalProfit, currency)}
            title={
              kpis.hasManual
                ? `${fmtMoney(kpis.totalProfit, currency)} (Katalog: ${fmtMoney(
                    kpis.catalogProfit,
                    currency
                  )} · Jasa/Manual: ${fmtMoney(kpis.manualProfit, currency)})`
                : fmtMoney(kpis.totalProfit, currency)
            }
            subLabel={
              kpis.hasManual
                ? "Katalog + jasa/manual (modal Rp 0)"
                : "Laba kotor produk"
            }
            icon={PiggyBank}
            href="/sales"
          />
        </div>
      )}

      {/* Charts Row */}
      {canSeeSales && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl shadow-card p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm sm:text-base font-bold text-slate-800">
                Tren Penjualan ({rangeDays} Hari)
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChartType("bar")}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                    chartType === "bar"
                      ? "bg-brand-light text-brand"
                      : "text-slate-400 hover:bg-slate-100"
                  }`}
                  title="Grafik Batang"
                >
                  <BarChart3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setChartType("line")}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                    chartType === "line"
                      ? "bg-brand-light text-brand"
                      : "text-slate-400 hover:bg-slate-100"
                  }`}
                  title="Grafik Garis"
                >
                  <LineChartIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="h-[280px] sm:h-[300px] w-full">
              {filteredOrders.length ? (
                <ResponsiveContainer
                  key={`trend-${rangeDays}-${chartType}`}
                  width="100%"
                  height="100%"
                >
                  {chartType === "bar" ? (
                    <BarChart data={trendData} barGap={4}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10.5, fill: "#64748b" }}
                        interval={rangeDays === 30 ? 3 : 0}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: "#64748b" }}
                        tickFormatter={(v: number) => fmtCompact(v, currency)}
                        width={68}
                      />
                      <Tooltip
                        formatter={(val: number) => fmtMoney(val, currency)}
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="sales"
                        name="Penjualan"
                        fill="#c94c52"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                        isAnimationActive
                        animationDuration={650}
                        animationEasing="ease-out"
                      />
                      <Bar
                        dataKey="aov"
                        name="AOV"
                        fill="#94a3b8"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                        isAnimationActive
                        animationBegin={120}
                        animationDuration={650}
                        animationEasing="ease-out"
                      />
                    </BarChart>
                  ) : (
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10.5, fill: "#64748b" }}
                        interval={rangeDays === 30 ? 3 : 0}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: "#64748b" }}
                        tickFormatter={(v: number) => fmtCompact(v, currency)}
                        width={68}
                      />
                      <Tooltip
                        formatter={(val: number) => fmtMoney(val, currency)}
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line
                        type="monotone"
                        dataKey="sales"
                        name="Penjualan"
                        stroke="#c94c52"
                        strokeWidth={2.5}
                        dot={{ r: rangeDays === 30 ? 2 : 3.5 }}
                        activeDot={{ r: 5 }}
                        isAnimationActive
                        animationDuration={700}
                        animationEasing="ease-out"
                      />
                      <Line
                        type="monotone"
                        dataKey="aov"
                        name="AOV"
                        stroke="#64748b"
                        strokeWidth={2.5}
                        dot={{ r: rangeDays === 30 ? 2 : 3.5 }}
                        activeDot={{ r: 5 }}
                        isAnimationActive
                        animationBegin={140}
                        animationDuration={700}
                        animationEasing="ease-out"
                      />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Belum ada data penjualan pada rentang ini.
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl shadow-card p-5 sm:p-6 flex flex-col">
            <h3 className="text-sm sm:text-base font-bold text-slate-800 text-center mb-4">
              Top 5 Produk Terjual ({rangeDays} Hari)
            </h3>
            <div className="h-[280px] sm:h-[300px] w-full flex-1">
              {topProducts.length ? (
                <ResponsiveContainer key={`pie-${rangeDays}`} width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={topProducts}
                      dataKey="qty"
                      nameKey="name"
                      innerRadius="48%"
                      outerRadius="78%"
                      paddingAngle={2}
                      isAnimationActive
                      animationDuration={700}
                      animationEasing="ease-out"
                    >
                      {topProducts.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => {
                        const pct =
                          totalTopQty > 0 ? ((val / totalTopQty) * 100).toFixed(1) : "0";
                        return `${val} pcs (${pct}%)`;
                      }}
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid #e2e8f0",
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Belum ada penjualan produk pada rentang ini.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Low Stock & Piutang Alert */}
      {canSeeSales && receivableSummary && receivableSummary.count > 0 && (
        <Link
          href="/receivables"
          className="block bg-white rounded-2xl shadow-card p-4 sm:p-5 border border-amber-200 hover:border-brand/40 transition"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  {receivableSummary.count} Nota Tempo Belum Lunas
                  {receivableSummary.overdueCount > 0 && (
                    <span className="ml-2 px-2 py-0.5 rounded-full bg-red-50 text-red-600 text-[11px] font-bold">
                      {receivableSummary.overdueCount} Jatuh Tempo
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500">
                  Total sisa piutang:{" "}
                  <strong className="text-red-600">
                    {fmtMoney(receivableSummary.totalRemaining, currency)}
                  </strong>
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-brand hover:underline">
              Kelola Pelunasan →
            </span>
          </div>
        </Link>
      )}

      {/* Low Stock Alert */}
      <div className="bg-white rounded-2xl shadow-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm sm:text-base font-bold text-slate-800">
              Peringatan Stok Menipis ({lowStocks.length})
            </h3>
          </div>
          <Link
            href="/inventory"
            className="text-xs font-semibold text-brand hover:underline"
          >
            Kelola Barang →
          </Link>
        </div>

        {lowStocks.length ? (
          <div className="overflow-auto max-h-72">
            <table className="w-full text-left border-collapse min-w-[480px]">
              <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
                <tr className="text-[11px] font-bold text-slate-400 uppercase">
                  <th className="py-2.5 px-2">SKU</th>
                  <th className="py-2.5 px-2">Nama Barang</th>
                  <th className="py-2.5 px-2 text-right">Stok</th>
                  <th className="py-2.5 px-2 text-right">Min. Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {lowStocks.slice(0, 8).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-2 font-mono text-xs text-slate-500">{p.sku}</td>
                    <td className="py-2.5 px-2 font-semibold text-slate-800">{p.name}</td>
                    <td
                      className={`py-2.5 px-2 text-right font-extrabold ${
                        p.stock <= 0 ? "text-red-600" : "text-amber-600"
                      }`}
                    >
                      {p.stock}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-500">{p.min_stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-emerald-600 font-medium py-3">
            Semua stok barang di cabang ini dalam kondisi aman.
          </p>
        )}
      </div>
    </div>
  );
}
