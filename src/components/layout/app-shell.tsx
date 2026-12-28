"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  Banknote,
  Boxes,
  Building2,
  FilePlus2,
  FileSpreadsheet,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  PackagePlus,
  Receipt,
  Settings,
  ShoppingCart,
  Store,
  Tags,
  User,
  UserCog,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ROLE_LABELS } from "@/lib/format";
import { NAV_ITEMS, PAGE_TITLES, TAB_TITLES, type NavItem } from "@/lib/nav";
import { setActiveBranchAction, signOutAction } from "@/app/actions/auth";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { RouteSkeleton } from "@/components/ui/route-skeleton";
import type { Branch, Profile, StoreSettings } from "@/types/database";

function NavIcon({ name, className }: { name: NavItem["icon"]; className?: string }) {
  const cls = cn("w-4 h-4 shrink-0", className);
  switch (name) {
    case "dashboard":
      return <LayoutDashboard className={cls} />;
    case "pos":
      return <ShoppingCart className={cls} />;
    case "inventory":
      return <Boxes className={cls} />;
    case "catalog":
      return <LayoutGrid className={cls} />;
    case "inventory-new":
      return <PackagePlus className={cls} />;
    case "sales":
      return <Receipt className={cls} />;
    case "receivables":
      return <Wallet className={cls} />;
    case "receipts-new":
      return <FilePlus2 className={cls} />;
    case "quotations":
      return <FileSpreadsheet className={cls} />;
    case "customers":
      return <User className={cls} />;
    case "purchase-orders":
      return <Tags className={cls} />;
    case "vendors":
      return <Store className={cls} />;
    case "branches":
      return <Building2 className={cls} />;
    case "users":
      return <UserCog className={cls} />;
    case "payroll":
      return <Banknote className={cls} />;
    case "settings":
      return <Settings className={cls} />;
  }
}

interface AppShellProps {
  profile: Profile;
  branches: Branch[];
  activeBranchId: string | null;
  settings: StoreSettings;
  children: React.ReactNode;
}

export function AppShell({
  profile,
  branches,
  activeBranchId,
  settings,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Cache tampilan per (branch + route) untuk efek Stale-While-Revalidate:
  // saat pindah tab yang sudah pernah dimuat, tampilkan data lama seketika,
  // lalu otomatis perbarui ketika data segar selesai diambil dari server.
  const viewCacheRef = useRef<Map<string, React.ReactNode>>(new Map());
  const prevBranchRef = useRef<string | null>(activeBranchId);

  if (prevBranchRef.current !== activeBranchId) {
    viewCacheRef.current.clear();
    prevBranchRef.current = activeBranchId;
  }

  const currentCacheKey = `${activeBranchId ?? "all"}:${pathname}`;

  useEffect(() => {
    viewCacheRef.current.set(currentCacheKey, children);
  }, [currentCacheKey, children]);

  // Bersihkan pending state begitu route baru selesai dimuat
  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  // Pengaman jika navigasi dibatalkan / gagal
  useEffect(() => {
    if (!pendingHref) return;
    const t = setTimeout(() => setPendingHref(null), 10000);
    return () => clearTimeout(t);
  }, [pendingHref]);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    if (pathname === href) {
      setPendingHref(null);
      return;
    }
    setPendingHref(href);
  };

  const pendingCacheKey = pendingHref
    ? `${activeBranchId ?? "all"}:${pendingHref}`
    : null;
  const cachedPendingView = pendingCacheKey
    ? viewCacheRef.current.get(pendingCacheKey) ?? null
    : null;

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(profile.role));
  const settingsItem = visibleItems.find((i) => i.href === "/settings");
  const mainItems = visibleItems.filter((i) => i.href !== "/settings");

  const mobilePrimary = ["/", "/pos", "/inventory", "/sales"]
    .map((href) => visibleItems.find((i) => i.href === href))
    .filter((x): x is NavItem => Boolean(x));

  const displayPath = pendingHref ?? pathname;

  const isRouteActive = (href: string) => {
    if (href === "/") return displayPath === "/";
    if (href === "/inventory") return displayPath === "/inventory";
    return displayPath === href || displayPath.startsWith(href + "/");
  };

  const pageTitle =
    PAGE_TITLES[displayPath] ??
    (displayPath.startsWith("/sales/") && displayPath.endsWith("/receipt")
      ? "Cetak Nota"
      : displayPath.startsWith("/purchase-orders/") && displayPath.endsWith("/print")
      ? "Cetak Purchase Order"
      : displayPath.startsWith("/quotations/") && displayPath !== "/quotations/new"
      ? "Surat Penawaran"
      : displayPath.startsWith("/payroll/") && displayPath.endsWith("/slip")
      ? "Slip Gaji Karyawan"
      : "In-Tech Management");

  const tabTitle =
    TAB_TITLES[displayPath] ??
    (displayPath.startsWith("/sales/") && displayPath.endsWith("/receipt")
      ? "Cetak Nota"
      : displayPath.startsWith("/purchase-orders/") && displayPath.endsWith("/print")
      ? "Cetak PO"
      : displayPath.startsWith("/quotations/") && displayPath !== "/quotations/new"
      ? "Surat Penawaran"
      : displayPath.startsWith("/payroll/") && displayPath.endsWith("/slip")
      ? "Slip Gaji"
      : "POS");

  useEffect(() => {
    document.title = `In-Tech Management-${tabTitle}`;
  }, [tabTitle]);

  const handleBranchChange = (branchId: string) => {
    startTransition(async () => {
      const res = await setActiveBranchAction(branchId);
      if (res?.error) {
        toast.error(res.error);
      } else {
        viewCacheRef.current.clear();
        const b = branches.find((x) => x.id === branchId);
        toast.success(`Beralih ke ${b?.name ?? "cabang terpilih"}`);
        router.refresh();
      }
    });
  };

  const handleLogout = () => {
    startTransition(async () => {
      viewCacheRef.current.clear();
      await signOutAction();
    });
  };

  // Grouping helper for desktop sidebar dividers
  let lastGroup = 0;

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden w-full flex bg-surface p-0 md:p-3 lg:p-4 gap-0 md:gap-4">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex flex-col w-60 lg:w-64 shrink-0 bg-gradient-to-b from-[#c94c52] to-[#b33d43] text-white rounded-3xl shadow-sidebar p-5 justify-between h-full no-print">
        <div className="flex flex-col min-h-0 flex-1">
          <Link href="/" className="block mb-5 shrink-0">
            <div className="bg-white rounded-2xl px-3 py-2.5 shadow-sm flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-in-tech.png"
                alt="IN-TECH Innovation & Technology"
                className="w-full h-11 object-contain"
              />
            </div>
            <span className="text-[11px] text-white/85 font-medium truncate block text-center mt-2">
              CashierPro · {settings.store_name}
            </span>
          </Link>

          <nav className="space-y-1 overflow-y-auto pr-1 flex-1">
            {mainItems.map((item) => {
              const showDivider = lastGroup !== 0 && item.group !== lastGroup;
              lastGroup = item.group;
              const active = isRouteActive(item.href);
              return (
                <div key={item.href}>
                  {showDivider && <div className="my-2.5 border-t border-white/15" />}
                  <Link
                    href={item.href}
                    prefetch={true}
                    onClick={(e) => handleNavClick(e, item.href)}
                    className={cn(
                      "w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition",
                      active
                        ? "bg-brand-active text-white shadow-sm"
                        : "text-white/85 hover:bg-white/10"
                    )}
                  >
                    <NavIcon name={item.icon} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </div>
              );
            })}
          </nav>
        </div>

        {settingsItem && (
          <div className="pt-3 mt-3 border-t border-white/15 shrink-0">
            <Link
              href={settingsItem.href}
              prefetch={true}
              onClick={(e) => handleNavClick(e, settingsItem.href)}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition",
                isRouteActive(settingsItem.href)
                  ? "bg-brand-active text-white shadow-sm"
                  : "text-white/85 hover:bg-white/10"
              )}
            >
              <NavIcon name={settingsItem.icon} />
              <span>{settingsItem.label}</span>
            </Link>
          </div>
        )}
      </aside>

      {/* MAIN AREA */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 md:h-full md:overflow-hidden bg-surface md:bg-white/60 md:rounded-3xl pb-24 md:pb-0">
        {/* TOP HEADER */}
        <header className="sticky top-0 z-30 shrink-0 bg-white/85 backdrop-blur-md md:rounded-t-3xl border-b border-slate-100/80 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print overflow-hidden">
          {pendingHref && (
            <div className="absolute top-0 left-0 right-0 h-[3px] bg-brand-light overflow-hidden">
              <div className="h-full w-1/3 bg-brand rounded-full nav-progress-bar" />
            </div>
          )}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="md:hidden w-8 h-8 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 shadow-xs"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/favicon.png"
                alt="IN-TECH"
                className="w-full h-full object-contain"
              />
            </Link>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-800 truncate leading-tight">
                {pageTitle}
              </h2>
              {branches.length > 0 && profile.role !== "owner" && (
                <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                  {branches.find((b) => b.id === activeBranchId)?.name ?? "Cabang Utama"}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Branch Switcher untuk Owner */}
            {profile.role === "owner" && branches.length > 0 && (
              <div className="hidden lg:flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-full">
                <Building2 className="w-3.5 h-3.5 text-brand shrink-0" />
                <select
                  value={activeBranchId ?? ""}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  disabled={isPending}
                  className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none max-w-[170px] truncate cursor-pointer"
                  aria-label="Pilih cabang aktif"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Indikator Sinkronisasi SWR */}
            {pendingHref && cachedPendingView && (
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-brand-active bg-brand-light px-2.5 py-1 rounded-full">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Memperbarui...</span>
              </div>
            )}

            {/* Status koneksi real-time */}
            <div
              className={cn(
                "hidden sm:flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full",
                online
                  ? "text-emerald-600 bg-emerald-50"
                  : "text-amber-700 bg-amber-50"
              )}
            >
              {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{online ? "Online" : "Offline"}</span>
            </div>

            {/* User Greeting & Avatar */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right leading-tight">
                <p className="text-xs font-semibold text-slate-800 max-w-[120px] truncate">
                  {profile.full_name}
                </p>
                <p className="text-[10px] font-medium text-slate-400">
                  {ROLE_LABELS[profile.role]}
                </p>
              </div>
              <div className="w-9 h-9 rounded-full bg-brand-light text-brand font-bold text-sm flex items-center justify-center border-2 border-white shadow-sm shrink-0">
                {profile.full_name.charAt(0).toUpperCase()}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLogoutOpen(true)}
              title="Keluar"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-brand flex items-center justify-center transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* CONTENT (penuh ke samping di layar besar + Stale-While-Revalidate) */}
        <main className="flex-1 min-h-0 md:overflow-y-auto p-4 sm:p-5 lg:p-6 w-full">
          {pendingHref ? (
            cachedPendingView ? (
              <div className="h-full pointer-events-none opacity-90 transition-opacity duration-150">
                {cachedPendingView}
              </div>
            ) : (
              <RouteSkeleton href={pendingHref} />
            )
          ) : (
            children
          )}
        </main>
      </div>

      {/* MOBILE FLOATING PILL NAV */}
      <nav className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-sm bg-gradient-to-r from-[#c94c52] to-[#b33d43] rounded-full shadow-floatnav px-3 py-2 flex items-center justify-around text-white no-print">
        {mobilePrimary.map((item) => {
          const active = isRouteActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.href)}
              aria-label={item.label}
              className={cn(
                "w-11 h-11 rounded-full flex items-center justify-center transition",
                active ? "bg-brand-active text-white shadow-inner" : "text-white/85"
              )}
            >
              <NavIcon name={item.icon} className="w-5 h-5" />
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Menu lainnya"
          className="w-11 h-11 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 transition"
        >
          <Menu className="w-5 h-5" />
        </button>
      </nav>

      {/* MOBILE DRAWER (semua menu + Branch Switcher Owner) */}
      {drawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-[70] bg-slate-900/45 backdrop-blur-[2px] flex justify-end no-print"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="bg-white w-[82%] max-w-xs h-full shadow-2xl flex flex-col p-5 fade-in">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/favicon.png"
                    alt="IN-TECH"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-slate-800">CashierPro</p>
                  <p className="text-[11px] text-slate-400">{ROLE_LABELS[profile.role]}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {profile.role === "owner" && branches.length > 0 && (
              <div className="py-3 border-b border-slate-100">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Cabang Aktif
                </label>
                <select
                  value={activeBranchId ?? ""}
                  onChange={(e) => {
                    handleBranchChange(e.target.value);
                    setDrawerOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {visibleItems.map((item) => {
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={(e) => {
                      handleNavClick(e, item.href);
                      setDrawerOpen(false);
                    }}
                    className={cn(
                      "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition",
                      active
                        ? "bg-brand-light text-brand-active font-semibold"
                        : "text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    <NavIcon name={item.icon} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setLogoutOpen(true);
              }}
              className="mt-2 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-50 text-red-600 text-sm font-semibold"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={logoutOpen}
        title="Keluar dari CashierPro"
        message="Apakah Anda yakin ingin mengakhiri sesi login saat ini?"
        confirmLabel="Keluar"
        loading={isPending}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
      />
    </div>
  );
}
