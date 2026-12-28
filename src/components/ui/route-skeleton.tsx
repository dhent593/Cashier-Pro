"use client";

interface RouteSkeletonProps {
  href?: string | null;
}

export function RouteSkeleton({ href = "/" }: RouteSkeletonProps) {
  const path = href ?? "/";

  // Dashboard: 4 KPI + 2 chart panels + low stock table
  if (path === "/") {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex items-center justify-between gap-3">
          <div className="h-4 w-56 rounded bg-slate-200" />
          <div className="h-9 w-48 rounded-xl bg-white shadow-sm border border-slate-100" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-2xl shadow-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-20 rounded bg-slate-200" />
                <div className="w-9 h-9 rounded-full bg-brand-light" />
              </div>
              <div className="h-7 w-28 rounded bg-slate-200" />
              <div className="h-0.5 w-full rounded bg-brand/30" />
              <div className="h-3 w-24 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl shadow-card p-6 h-[340px] flex flex-col justify-between">
            <div className="h-4 w-40 rounded bg-slate-200" />
            <div className="flex items-end gap-3 h-56 pt-4">
              {[40, 75, 55, 90, 65, 80, 50, 70].map((h, i) => (
                <div
                  key={i}
                  style={{ height: `${h}%` }}
                  className="flex-1 rounded-t-lg bg-slate-100"
                />
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 bg-white rounded-2xl shadow-card p-6 h-[340px] flex flex-col items-center justify-center gap-5">
            <div className="h-4 w-36 rounded bg-slate-200" />
            <div className="w-44 h-44 rounded-full border-[28px] border-brand-light/70" />
          </div>
        </div>
      </div>
    );
  }

  // POS Split-Screen (list barang kiri + perhitungan lebar kanan)
  if (path === "/pos") {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 md:h-full animate-pulse">
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl shadow-card p-4 space-y-3">
          <div className="h-10 w-full rounded-xl bg-slate-200" />
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-6 w-14 rounded-full bg-slate-100" />
            ))}
          </div>
          <div className="space-y-2 pt-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-12 w-full rounded-xl bg-slate-50 border border-slate-100" />
            ))}
          </div>
        </div>
        <div className="hidden lg:block lg:col-span-7 xl:col-span-8">
          <div className="bg-white rounded-2xl shadow-card p-5 h-full min-h-[520px] flex flex-col justify-between">
            <div className="space-y-3">
              <div className="h-5 w-44 rounded bg-slate-200" />
              <div className="h-10 w-full rounded-xl bg-slate-100" />
            </div>
            <div className="space-y-2.5 my-4">
              <div className="h-16 w-full rounded-xl bg-slate-100" />
              <div className="h-16 w-full rounded-xl bg-slate-100" />
            </div>
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="h-16 w-full rounded-2xl bg-brand-light" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-12 rounded-xl bg-slate-100" />
                <div className="h-12 rounded-xl bg-slate-100" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Input Barang, Buat Nota & Buat Penawaran (full-width 2 kolom)
  if (
    path === "/receipts/new" ||
    path === "/inventory/new" ||
    path === "/quotations/new"
  ) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 md:h-full animate-pulse">
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl shadow-card p-5 space-y-4">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-brand-light" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-56 rounded bg-slate-200" />
              <div className="h-3 w-72 rounded bg-slate-100" />
            </div>
          </div>
          <div className="h-10 w-full rounded-xl bg-slate-100" />
          <div className="h-36 w-full rounded-xl bg-slate-50 border border-slate-100" />
        </div>
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl shadow-card p-5 space-y-4">
          <div className="h-40 w-full rounded-2xl bg-slate-100" />
          <div className="h-24 w-full rounded-2xl bg-brand-light" />
          <div className="h-12 w-full rounded-xl bg-brand-light" />
        </div>
      </div>
    );
  }

  // Settings (full-width 2 kolom)
  if (path === "/settings") {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 w-full animate-pulse">
        <div className="xl:col-span-6 space-y-5">
          <div className="bg-white rounded-2xl shadow-card p-6 h-80 space-y-4">
            <div className="h-5 w-48 rounded bg-slate-200" />
            <div className="h-10 w-full rounded-xl bg-slate-100" />
            <div className="h-10 w-full rounded-xl bg-slate-100" />
            <div className="h-16 w-full rounded-xl bg-slate-100" />
          </div>
          <div className="bg-white rounded-2xl shadow-card p-6 h-40" />
        </div>
        <div className="xl:col-span-6 space-y-5">
          <div className="bg-white rounded-2xl shadow-card p-6 h-52" />
          <div className="bg-white rounded-2xl shadow-card p-6 h-40" />
          <div className="bg-white rounded-2xl shadow-card p-6 h-32" />
        </div>
      </div>
    );
  }

  // Cards grid (Branches)
  if (path === "/branches") {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="bg-white rounded-2xl shadow-card p-5 flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-4 w-44 rounded bg-slate-200" />
            <div className="h-3 w-72 rounded bg-slate-100" />
          </div>
          <div className="h-10 w-36 rounded-xl bg-brand-light" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl shadow-card p-5 h-44 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-light" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3 w-16 rounded bg-slate-200" />
                  <div className="h-4 w-40 rounded bg-slate-200" />
                </div>
              </div>
              <div className="h-3 w-full rounded bg-slate-100" />
              <div className="h-3 w-2/3 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Inventory, Receivables, Quotations & Payroll (KPI + Table) or default table pages
  const showKpis =
    path === "/inventory" ||
    path === "/receivables" ||
    path === "/quotations" ||
    path === "/payroll" ||
    path === "/catalog";
  return (
    <div className="flex flex-col gap-5 md:h-full md:min-h-0 animate-pulse">
      {showKpis && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-2xl shadow-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-20 rounded bg-slate-200" />
                <div className="w-9 h-9 rounded-full bg-brand-light" />
              </div>
              <div className="h-7 w-24 rounded bg-slate-200" />
              <div className="h-0.5 w-full rounded bg-brand/30" />
              <div className="h-3 w-24 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-card p-5 flex-1 min-h-0 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="h-10 w-full sm:w-72 rounded-xl bg-slate-200" />
          <div className="h-10 w-32 rounded-xl bg-brand-light" />
        </div>
        <div className="space-y-2.5 flex-1 overflow-hidden">
          <div className="h-8 w-full rounded-lg bg-slate-100" />
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="h-11 w-full rounded-xl bg-slate-50 border border-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
}
