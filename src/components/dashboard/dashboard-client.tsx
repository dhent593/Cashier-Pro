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
}

interface TopProductRow {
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
  topProducts: TopProductRow[];
  lowStocks: LowStockRow[];
  activeBranchName: string;
  currency: CurrencySymbol;
  role: UserRole;
}

const PIE_COLORS = ["#5b8fb9", "#7fb0d6", "#3a678c", "#9ec5e3", "#6fa2b8"];

export function DashboardClient({
  orders,
  topProducts,
  lowStocks,
  activeBranchName,
  currency,
  role,
}: DashboardClientProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [chartType, setChartType] = useState<"bar" | "line">("bar");

  const filteredOrders = useMemo(() => {
    const cutoff = Date.now() - rangeDays * 86400000;
    return orders.filter((o) => new Date(o.created_at).getTime() >= cutoff);
  }, [orders, rangeDays]);

  const kpis = useMemo(() => {
    const totalSales = filteredOrders.reduce((s, o) => s + Number(o.grand_total || 0), 0);
    const totalProfit = filteredOrders.reduce((s, o) => s + Number(o.total_profit || 0), 0);
    const count = filteredOrders.length;
    const aov = count > 0 ? totalSales / count : 0;
    return { totalSales, totalProfit, count, aov };
  }, [filteredOrders]);

  const trendData = useMemo(() => {
    const grouped = new Map<string, { sortKey: string; label: string; sales: number; count: number }>();
    for (const o of filteredOrders) {
      const d = new Date(o.created_at);
      const sortKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
      const prev = grouped.get(sortKey) ?? { sortKey, label, sales: 0, count: 0 };
      prev.sales += Number(o.grand_total || 0);
      prev.count += 1;
      grouped.set(sortKey, prev);
    }
    return Array.from(grouped.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((g) => ({
        label: g.label,
        sales: Math.round(g.sales),
        aov: Math.round(g.count > 0 ? g.sales / g.count : 0),
      }));
  }, [filteredOrders]);

  const canSeeSales = ["owner", "admin", "kasir"].includes(role);

  return (
    <div className="space-y-6 fade-in">
      {/* Header Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Ringkasan performa cabang:{" "}
            <strong className="text-slate-800">{activeBranchName}</strong>
          </p>
        </div>
        {canSeeSales && (
          <div className="inline-flex rounded-xl bg-white shadow-sm border border-slate-100 p-1 w-fit">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  rangeDays === d
                    ? "bg-brand text-white"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {d} Hari
              </button>
            ))}
          </div>
        )}
      </div>

      {/* KPI Grid */}
      {canSeeSales && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <KpiCard
            label="Penjualan"
            value={fmtCompact(kpis.totalSales, currency)}
            title={fmtMoney(kpis.totalSales, currency)}
            subLabel={`Total kotor (${rangeDays} hari)`}
            icon={ShoppingBag}
          />
          <KpiCard
            label="Jumlah Order"
            value={`#${kpis.count}`}
            subLabel="Transaksi selesai"
            icon={Hash}
          />
          <KpiCard
            label="AOV"
            value={fmtCompact(kpis.aov, currency)}
            title={fmtMoney(kpis.aov, currency)}
            subLabel="Rata-rata per transaksi"
            icon={BarChart3}
          />
          <KpiCard
            label="Estimasi Profit"
            value={fmtCompact(kpis.totalProfit, currency)}
            title={fmtMoney(kpis.totalProfit, currency)}
            subLabel="Laba kotor produk"
            icon={PiggyBank}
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
              {trendData.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  {chartType === "bar" ? (
                    <BarChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                      <Tooltip
                        formatter={(val: number) => fmtMoney(val, currency)}
                        contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="sales" name="Penjualan" fill="#5b8fb9" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="aov" name="AOV" fill="#9bc2df" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                      <Tooltip
                        formatter={(val: number) => fmtMoney(val, currency)}
                        contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line
                        type="monotone"
                        dataKey="sales"
                        name="Penjualan"
                        stroke="#5b8fb9"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="aov"
                        name="AOV"
                        stroke="#8ab6d6"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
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
              Top 5 Produk Terjual
            </h3>
            <div className="h-[280px] sm:h-[300px] w-full flex-1">
              {topProducts.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={topProducts}
                      dataKey="qty"
                      nameKey="name"
                      innerRadius="48%"
                      outerRadius="78%"
                      paddingAngle={2}
                    >
                      {topProducts.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => `${val} pcs`}
                      contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Belum ada penjualan produk.
                </div>
              )}
            </div>
          </div>
        </div>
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
