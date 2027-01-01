"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Building2,
  Calculator,
  Cable,
  Camera,
  Check,
  ChevronRight,
  GraduationCap,
  HardDrive,
  Home,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  School,
  Sliders,
  Store,
  Trash2,
  Warehouse,
  Wrench,
  X,
} from "lucide-react";
import { fmtMoney, formatDays } from "@/lib/format";
import {
  STORE_SERVICES_TAGLINE,
  STORE_WA_INTL,
  STORE_WA_NUMBER,
} from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";
import {
  buildRabWhatsAppMessage,
  estimateRecordingDays,
  isRabItemCompatible,
  RAB_ADDON_SLOTS,
  RAB_LOCATION_PRESETS,
  RAB_SLOT_MAP,
  recommendChannelCount,
  type RabLineSummary,
} from "@/lib/rab";
import type { PublicProduct, PublicRabItem, PublicStoreInfo } from "@/lib/catalog";

interface RabSimulatorViewProps {
  store: PublicStoreInfo;
  rabItems: PublicRabItem[];
  catalogExtras: PublicProduct[];
}

const LOCATION_ICONS: Record<string, typeof Home> = {
  rumah: Home,
  ruko: Store,
  kantor: Building2,
  gudang: Warehouse,
  sekolah: School,
  lainnya: Sliders,
};

interface SelectedExtraCatalogItem {
  productId: string;
  qty: number;
}

export function RabSimulatorView({
  store,
  rabItems,
  catalogExtras,
}: RabSimulatorViewProps) {
  const currency = store.currency;
  const waPhone = normalizeWaPhone(store.phone) || STORE_WA_INTL;

  const [printDate, setPrintDate] = useState("");
  useEffect(() => {
    setPrintDate(
      new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    );
  }, []);

  // State wizard
  const [locationId, setLocationId] = useState<string>("rumah");
  const [system, setSystem] = useState<"analog" | "ip">("analog");
  const [indoorQty, setIndoorQty] = useState<number>(2);
  const [outdoorQty, setOutdoorQty] = useState<number>(2);
  const [cableMeters, setCableMeters] = useState<number>(60);
  const [includeInstall, setIncludeInstall] = useState<boolean>(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);

  // Selected item IDs per core slot (indoor & outdoor support pilih model berbeda per kamera)
  const [indoorSelections, setIndoorSelections] = useState<string[]>([]);
  const [outdoorSelections, setOutdoorSelections] = useState<string[]>([]);
  const [recorderItemId, setRecorderItemId] = useState<string>("");
  const [recorderManual, setRecorderManual] = useState<boolean>(false);
  const [cableItemId, setCableItemId] = useState<string>("");
  const [hddItemId, setHddItemId] = useState<string>("");
  const [installItemId, setInstallItemId] = useState<string>("");

  // Selected add-ons mapped by rab_item.id -> qty (presence means enabled)
  const [addonQtys, setAddonQtys] = useState<Record<string, number>>({});
  const [addonEnabled, setAddonEnabled] = useState<Record<string, boolean>>({});

  // Extra arbitrary catalog products chosen by customer
  const [extraItems, setExtraItems] = useState<SelectedExtraCatalogItem[]>([]);
  const [extraPickerId, setExtraPickerId] = useState<string>("");

  const totalCameras = indoorQty + outdoorQty;
  const recommendedCh = recommendChannelCount(Math.max(1, totalCameras));

  // Filter options by system type
  const indoorOptions = useMemo(
    () =>
      rabItems.filter(
        (it) =>
          it.slot === "camera_indoor" && isRabItemCompatible(it.system_type, system)
      ),
    [rabItems, system]
  );

  const outdoorOptions = useMemo(
    () =>
      rabItems.filter(
        (it) =>
          it.slot === "camera_outdoor" && isRabItemCompatible(it.system_type, system)
      ),
    [rabItems, system]
  );

  const recorderOptions = useMemo(() => {
    const slotName = system === "ip" ? "recorder_ip" : "recorder_analog";
    return rabItems.filter((it) => it.slot === slotName);
  }, [rabItems, system]);

  const cableOptions = useMemo(
    () =>
      rabItems.filter(
        (it) => it.slot === "cable" && isRabItemCompatible(it.system_type, system)
      ),
    [rabItems, system]
  );

  const hddOptions = useMemo(
    () =>
      rabItems
        .filter(
          (it) => it.slot === "hdd" && isRabItemCompatible(it.system_type, system)
        )
        .sort((a, b) => (a.storage_tb ?? 0) - (b.storage_tb ?? 0)),
    [rabItems, system]
  );

  const installOptions = useMemo(
    () =>
      rabItems.filter(
        (it) =>
          it.slot === "install_service" && isRabItemCompatible(it.system_type, system)
      ),
    [rabItems, system]
  );

  const addonOptions = useMemo(
    () =>
      rabItems.filter(
        (it) =>
          RAB_ADDON_SLOTS.includes(it.slot) &&
          isRabItemCompatible(it.system_type, system)
      ),
    [rabItems, system]
  );

  const pickDefault = (list: PublicRabItem[]) =>
    list.find((it) => it.is_default)?.id ?? list[0]?.id ?? "";

  // Auto-sync array pilihan model kamera per unit dengan jumlah kamera & kompatibilitas sistem
  useEffect(() => {
    const defId = pickDefault(indoorOptions);
    setIndoorSelections((prev) => {
      if (indoorOptions.length === 0) return prev.length === 0 ? prev : [];
      const next: string[] = [];
      for (let i = 0; i < indoorQty; i++) {
        const cur = prev[i];
        const valid = cur && indoorOptions.some((o) => o.id === cur);
        next.push(valid ? cur : defId);
      }
      if (next.length === prev.length && next.every((id, i) => id === prev[i])) return prev;
      return next;
    });
  }, [indoorOptions, indoorQty]);

  useEffect(() => {
    const defId = pickDefault(outdoorOptions);
    setOutdoorSelections((prev) => {
      if (outdoorOptions.length === 0) return prev.length === 0 ? prev : [];
      const next: string[] = [];
      for (let i = 0; i < outdoorQty; i++) {
        const cur = prev[i];
        const valid = cur && outdoorOptions.some((o) => o.id === cur);
        next.push(valid ? cur : defId);
      }
      if (next.length === prev.length && next.every((id, i) => id === prev[i])) return prev;
      return next;
    });
  }, [outdoorOptions, outdoorQty]);

  useEffect(() => {
    if (!cableOptions.some((i) => i.id === cableItemId)) {
      setCableItemId(pickDefault(cableOptions));
    }
  }, [cableOptions, cableItemId]);

  useEffect(() => {
    if (!installOptions.some((i) => i.id === installItemId)) {
      setInstallItemId(pickDefault(installOptions));
    }
  }, [installOptions, installItemId]);

  // Initial HDD selection based on default preset
  useEffect(() => {
    if (hddOptions.length === 0) {
      setHddItemId("");
      return;
    }
    if (hddItemId && hddOptions.some((h) => h.id === hddItemId)) return;
    const preset = RAB_LOCATION_PRESETS.find((p) => p.id === locationId);
    const matched = preset
      ? hddOptions.find((h) => (h.storage_tb ?? 0) >= preset.hddTb)
      : null;
    setHddItemId(matched?.id ?? pickDefault(hddOptions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hddOptions]);

  // Auto-recommend recorder based on totalCameras unless user picked manually
  useEffect(() => {
    if (recorderOptions.length === 0) {
      setRecorderItemId("");
      return;
    }
    if (recorderManual && recorderOptions.some((r) => r.id === recorderItemId)) return;
    const sorted = [...recorderOptions].sort(
      (a, b) => (a.channel_capacity ?? 999) - (b.channel_capacity ?? 999)
    );
    const best =
      sorted.find((r) => (r.channel_capacity ?? 0) >= Math.max(1, totalCameras)) ??
      sorted[sorted.length - 1];
    setRecorderItemId(best?.id ?? "");
  }, [recorderOptions, totalCameras, recorderManual, recorderItemId]);

  // Apply default enabled add-ons on mount
  useEffect(() => {
    const initialEnabled: Record<string, boolean> = {};
    for (const it of rabItems) {
      if (RAB_ADDON_SLOTS.includes(it.slot) && it.is_default) {
        initialEnabled[it.id] = true;
      }
    }
    if (Object.keys(initialEnabled).length > 0) {
      setAddonEnabled((prev) => ({ ...initialEnabled, ...prev }));
    }
  }, [rabItems]);

  const computeAddonQty = (it: PublicRabItem): number => {
    if (addonQtys[it.id] !== undefined) return addonQtys[it.id];
    if (it.default_qty_mode === "per_camera") {
      return Math.max(1, totalCameras) * (it.default_qty || 1);
    }
    if (it.default_qty_mode === "per_conduit_3m") {
      return Math.max(1, Math.ceil(cableMeters / 3));
    }
    return Math.max(1, it.default_qty || 1);
  };

  const applyLocationPreset = (presetId: string) => {
    const preset = RAB_LOCATION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setLocationId(presetId);
    setIndoorQty(preset.indoor);
    setOutdoorQty(preset.outdoor);
    setCableMeters((preset.indoor + preset.outdoor) * preset.cablePerCamera);
    setRecorderManual(false);

    // Pilih sistem sesuai ketersediaan item di katalog
    const hasIp = rabItems.some(
      (i) => i.slot === "camera_indoor" || i.slot === "camera_outdoor"
        ? i.system_type === "ip"
        : i.slot === "recorder_ip"
    );
    const hasAnalog = rabItems.some(
      (i) => i.slot === "camera_indoor" || i.slot === "camera_outdoor"
        ? i.system_type === "analog"
        : i.slot === "recorder_analog"
    );
    if (preset.recommendedSystem === "ip" && hasIp) {
      setSystem("ip");
    } else if (hasAnalog) {
      setSystem("analog");
    }

    if (hddOptions.length > 0) {
      const matched =
        hddOptions.find((h) => (h.storage_tb ?? 0) >= preset.hddTb) ??
        hddOptions[hddOptions.length - 1];
      if (matched) setHddItemId(matched.id);
    }
  };

  const handleReset = () => {
    setLocationId("rumah");
    setSystem("analog");
    setIndoorQty(2);
    setOutdoorQty(2);
    setCableMeters(60);
    setIncludeInstall(true);
    setRecorderManual(false);
    setAddonQtys({});
    const defEnabled: Record<string, boolean> = {};
    for (const it of rabItems) {
      if (RAB_ADDON_SLOTS.includes(it.slot) && it.is_default) defEnabled[it.id] = true;
    }
    setAddonEnabled(defEnabled);
    setExtraItems([]);
    setExtraPickerId("");
  };

  const selectedRecorder = recorderOptions.find((i) => i.id === recorderItemId) ?? null;
  const selectedCable = cableOptions.find((i) => i.id === cableItemId) ?? null;
  const selectedHdd = hddOptions.find((i) => i.id === hddItemId) ?? null;
  const selectedInstall = installOptions.find((i) => i.id === installItemId) ?? null;

  // Build grouped summary lines (menggabungkan kamera dengan model yang sama)
  const { lines, totalKnown, hiddenPriceCount } = useMemo(() => {
    const out: RabLineSummary[] = [];

    const pushCameraGroup = (selectedIds: string[], options: PublicRabItem[]) => {
      if (options.length === 0 || selectedIds.length === 0) return;
      const counts = new Map<string, number>();
      for (const id of selectedIds) {
        if (!id) continue;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      for (const [id, qty] of counts) {
        const item = options.find((o) => o.id === id);
        if (!item || qty <= 0) continue;
        out.push({
          group: "Perangkat Utama",
          label: item.label,
          qty,
          unit: item.unit,
          unitPrice: item.price,
          hidePrice: item.hide_price,
          lineTotal: item.hide_price ? 0 : item.price * qty,
        });
      }
    };

    pushCameraGroup(indoorSelections.slice(0, indoorQty), indoorOptions);
    pushCameraGroup(outdoorSelections.slice(0, outdoorQty), outdoorOptions);

    if (totalCameras > 0 && selectedRecorder) {
      out.push({
        group: "Perangkat Utama",
        label: selectedRecorder.label,
        qty: 1,
        unit: selectedRecorder.unit,
        unitPrice: selectedRecorder.price,
        hidePrice: selectedRecorder.hide_price,
        lineTotal: selectedRecorder.hide_price ? 0 : selectedRecorder.price,
      });
    }

    if (cableMeters > 0 && selectedCable) {
      out.push({
        group: "Kabel & Penyimpanan",
        label: selectedCable.label,
        qty: cableMeters,
        unit: selectedCable.unit,
        unitPrice: selectedCable.price,
        hidePrice: selectedCable.hide_price,
        lineTotal: selectedCable.hide_price ? 0 : selectedCable.price * cableMeters,
      });
    }

    if (selectedHdd) {
      out.push({
        group: "Kabel & Penyimpanan",
        label: selectedHdd.label,
        qty: 1,
        unit: selectedHdd.unit,
        unitPrice: selectedHdd.price,
        hidePrice: selectedHdd.hide_price,
        lineTotal: selectedHdd.hide_price ? 0 : selectedHdd.price,
      });
    }

    if (includeInstall && totalCameras > 0 && selectedInstall) {
      out.push({
        group: "Jasa Instalasi",
        label: selectedInstall.label,
        qty: totalCameras,
        unit: selectedInstall.unit,
        unitPrice: selectedInstall.price,
        hidePrice: selectedInstall.hide_price,
        lineTotal: selectedInstall.hide_price ? 0 : selectedInstall.price * totalCameras,
      });
    }

    for (const ad of addonOptions) {
      if (!addonEnabled[ad.id]) continue;
      const qty = Math.max(0, computeAddonQty(ad));
      if (qty <= 0) continue;
      out.push({
        group: "Komponen Tambahan",
        label: ad.label,
        qty,
        unit: ad.unit,
        unitPrice: ad.price,
        hidePrice: ad.hide_price,
        lineTotal: ad.hide_price ? 0 : ad.price * qty,
      });
    }

    for (const ex of extraItems) {
      const prod = catalogExtras.find((p) => p.id === ex.productId);
      if (!prod || ex.qty <= 0) continue;
      out.push({
        group: "Komponen Tambahan",
        label: prod.name,
        qty: ex.qty,
        unit: prod.unit,
        unitPrice: prod.selling_price,
        hidePrice: prod.hide_price,
        lineTotal: prod.hide_price ? 0 : prod.selling_price * ex.qty,
      });
    }

    const total = out.reduce((acc, ln) => acc + (ln.hidePrice ? 0 : ln.lineTotal), 0);
    const hidden = out.filter((ln) => ln.hidePrice).length;
    return { lines: out, totalKnown: total, hiddenPriceCount: hidden };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    indoorQty,
    outdoorQty,
    totalCameras,
    cableMeters,
    includeInstall,
    indoorSelections,
    outdoorSelections,
    indoorOptions,
    outdoorOptions,
    selectedRecorder,
    selectedCable,
    selectedHdd,
    selectedInstall,
    addonOptions,
    addonEnabled,
    addonQtys,
    extraItems,
    catalogExtras,
  ]);

  const groupedLines = useMemo(() => {
    const groups: Array<{ name: string; items: RabLineSummary[] }> = [];
    for (const ln of lines) {
      let g = groups.find((x) => x.name === ln.group);
      if (!g) {
        g = { name: ln.group, items: [] };
        groups.push(g);
      }
      g.items.push(ln);
    }
    return groups;
  }, [lines]);

  const activeLocation =
    RAB_LOCATION_PRESETS.find((p) => p.id === locationId) ?? RAB_LOCATION_PRESETS[0];

  const recordingEstimate =
    selectedHdd?.storage_tb && totalCameras > 0
      ? estimateRecordingDays(selectedHdd.storage_tb, totalCameras)
      : "";

  const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(
    buildRabWhatsAppMessage({
      storeName: store.store_name,
      locationLabel: activeLocation.label,
      system,
      indoorQty,
      outdoorQty,
      cableMeters,
      hddLabel: selectedHdd?.label ?? "Tanpa Hardisk",
      lines,
      totalKnown,
      hiddenPriceCount,
      currency,
    })
  )}`;

  const handleAddExtraProduct = () => {
    if (!extraPickerId) return;
    setExtraItems((prev) => {
      const existing = prev.find((p) => p.productId === extraPickerId);
      if (existing) {
        return prev.map((p) =>
          p.productId === extraPickerId ? { ...p, qty: p.qty + 1 } : p
        );
      }
      return [...prev, { productId: extraPickerId, qty: 1 }];
    });
    setExtraPickerId("");
  };

  const hasAnyRabConfig = rabItems.length > 0;

  const renderSummaryBody = (compact = false) => (
    <div className="space-y-3.5">
      <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold">
        <span className="px-2 py-0.5 rounded-full bg-brand-light text-brand-active">
          {activeLocation.label}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
          {system === "ip" ? "IP Camera" : "Analog"}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
          {totalCameras} Kamera
        </span>
        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
          {cableMeters}m Kabel
        </span>
      </div>

      {lines.length === 0 ? (
        <p className="text-xs text-slate-400 italic py-4 text-center">
          Pilih komponen di sebelah kiri untuk melihat estimasi biaya RAB.
        </p>
      ) : (
        <div
          className={`space-y-3 ${compact ? "max-h-[45vh] overflow-y-auto pr-1" : "max-h-[380px] overflow-y-auto pr-1"}`}
        >
          {groupedLines.map((grp) => (
            <div key={grp.name} className="space-y-1.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {grp.name}
              </p>
              <div className="space-y-1.5">
                {grp.items.map((ln, i) => (
                  <div
                    key={`${grp.name}-${i}`}
                    className="flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-700 leading-snug">
                        {ln.label}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        {formatDays(ln.qty)} {ln.unit}
                        {!ln.hidePrice && ` × ${fmtMoney(ln.unitPrice, currency)}`}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-bold whitespace-nowrap ${
                        ln.hidePrice ? "text-amber-600 text-[11px]" : "text-slate-800"
                      }`}
                    >
                      {ln.hidePrice ? "Hubungi Admin" : fmtMoney(ln.lineTotal, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Total */}
      <div className="p-3.5 rounded-2xl bg-brand-light space-y-1">
        <p className="text-[10.5px] font-bold uppercase tracking-wider text-brand-active">
          Estimasi Total RAB
        </p>
        <p className="text-2xl font-extrabold text-brand-active tracking-tight">
          {fmtMoney(totalKnown, currency)}
        </p>
        {hiddenPriceCount > 0 && (
          <p className="text-[10.5px] font-semibold text-amber-800 bg-amber-100/80 px-2 py-1 rounded-lg">
            + {hiddenPriceCount} item berstatus &ldquo;Hubungi Admin&rdquo; belum masuk total.
          </p>
        )}
      </div>

      <p className="text-[10.5px] text-slate-400 leading-relaxed">
        * Perhitungan bersifat estimasi awal berdasarkan harga katalog. Biaya akhir dapat
        menyesuaikan kondisi jalur & survei lokasi.
      </p>

      {/* Actions */}
      <div className="space-y-2 pt-0.5">
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition shadow-sm"
        >
          <MessageCircle className="w-4 h-4" /> Kirim RAB ke WhatsApp
        </a>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak / PDF
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-surface text-slate-800 print:min-h-0 print:bg-white">
      {/* Header Publik Fixed */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 fixed top-0 left-0 right-0 z-40 shadow-xs no-print">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
          <Link href="/katalog" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt={store.store_name}
              className="h-9 sm:h-10 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-slate-800 truncate">
                Simulasi RAB Pemasangan
              </p>
              <p className="text-[9px] sm:text-[10px] font-semibold text-slate-500 truncate max-w-md">
                {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
              </p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/katalog"
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Katalog
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-brand-light hover:bg-brand text-brand-active hover:text-white text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak RAB
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Kirim WA
            </a>
          </div>
        </div>
      </header>

      <main
        id="receipt-print-area"
        className="pricelist-paper-a4 max-w-7xl mx-auto px-3.5 sm:px-6 pt-[104px] sm:pt-[76px] pb-24 lg:pb-10 print:p-0 print:max-w-none space-y-4 sm:space-y-5"
      >
        {/* Kop Surat A4 Khusus Print */}
        <div className="hidden print:flex items-end justify-between gap-6 pb-3.5 border-b-2 border-[#963036]">
          <div className="min-w-0 flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt={store.store_name}
              className="h-11 w-auto object-contain mb-1.5"
            />
            <p className="text-[9px] font-bold tracking-wide text-slate-700 leading-snug">
              {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
            </p>
            <div className="flex flex-wrap gap-x-3 text-[9.5px] text-slate-500 mt-1">
              {store.address && <span>{store.address}</span>}
              <span>
                {store.address ? "• " : ""}WA/Telp: {store.phone || STORE_WA_NUMBER}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
              Estimasi Rencana Anggaran Biaya
            </p>
            <h1 className="text-[15px] font-extrabold text-[#963036] uppercase mt-0.5">
              SIMULASI RAB PEMASANGAN CCTV
            </h1>
            {printDate && (
              <p className="text-[9.5px] font-semibold text-slate-600 mt-1">
                Tanggal: {printDate}
              </p>
            )}
          </div>
        </div>

        {/* Hero Card (layar) */}
        <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#c94c52] to-[#963036] text-white p-4 sm:p-6 shadow-sidebar overflow-hidden no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight">
                Simulasi RAB Pemasangan CCTV
              </h1>
              <p className="text-xs sm:text-sm text-white/85 max-w-2xl">
                Pilih lokasi, jumlah kamera, kabel, hardisk, dan komponen tambahan.
              </p>
            </div>
          </div>
        </div>

        {!hasAnyRabConfig && catalogExtras.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-card p-8 text-center space-y-3 no-print">
            <Calculator className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-base font-extrabold text-slate-800">
              Simulasi RAB Sedang Disiapkan
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Admin belum memetakan komponen CCTV untuk simulasi ini. Silakan konsultasi
              langsung melalui WhatsApp untuk mendapatkan estimasi cepat & gratis.
            </p>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              <MessageCircle className="w-4 h-4" /> Konsultasi via WhatsApp
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start no-print catalog-panel-enter">
            {/* PANEL KIRI — Form 4 Langkah */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-4">
              {!hasAnyRabConfig && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Admin belum memetakan slot utama (Kamera / DVR / Kabel / HDD) di tab{" "}
                  <strong>Simulasi RAB</strong>. Anda tetap bisa memilih produk lewat bagian{" "}
                  <strong>Tambah Item Katalog Lain</strong> di bawah.
                </div>
              )}

              {/* LANGKAH 1: Jenis Lokasi & Tipe Sistem */}
              <section className="bg-white rounded-2xl shadow-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-brand text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-800">
                      Jenis Lokasi & Tipe Sistem
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Pilih lokasi agar sistem otomatis memberi saran jumlah kamera & kabel
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                  {RAB_LOCATION_PRESETS.map((preset) => {
                    const Icon = LOCATION_ICONS[preset.id] ?? GraduationCap;
                    const active = locationId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyLocationPreset(preset.id)}
                        className={`p-3 rounded-xl border text-left transition-all duration-150 active:scale-[0.98] ${
                          active
                            ? "border-brand bg-brand-light/70 shadow-xs"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Icon
                            className={`w-4 h-4 ${
                              active ? "text-brand" : "text-slate-400"
                            }`}
                          />
                          {active && (
                            <span className="w-4 h-4 rounded-full bg-brand text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs font-extrabold ${
                            active ? "text-brand-active" : "text-slate-800"
                          }`}
                        >
                          {preset.label}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <p className="text-[11px] font-bold text-slate-600 mb-2">
                    Sistem Kamera:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: "analog",
                          label: "Analog (DVR)",
                          sub: "Ekonomis, kabel coaxial RG59+Power",
                        },
                        {
                          id: "ip",
                          label: "IP Camera (NVR / PoE)",
                          sub: "Resolusi tinggi, kabel LAN UTP",
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSystem(opt.id);
                          setRecorderManual(false);
                        }}
                        className={`p-3 rounded-xl border text-left transition ${
                          system === opt.id
                            ? "border-brand bg-brand-light/70"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <p
                          className={`text-xs font-extrabold ${
                            system === opt.id ? "text-brand-active" : "text-slate-800"
                          }`}
                        >
                          {opt.label}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* LANGKAH 2: Jumlah Kamera & Recorder */}
              <section className="bg-white rounded-2xl shadow-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-brand text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-800">
                        Jumlah Kamera & Recorder
                      </h2>
                      <p className="text-[11px] text-slate-400">
                        Channel {system === "ip" ? "NVR" : "DVR"} direkomendasikan otomatis
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-brand-light text-brand-active text-[11px] font-extrabold shrink-0">
                    {totalCameras} Titik
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Kamera Indoor */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Camera className="w-4 h-4 text-brand" />
                        <span className="text-xs font-extrabold text-slate-800">
                          Kamera Indoor
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 bg-white rounded-xl border border-slate-200 p-0.5">
                        <button
                          type="button"
                          onClick={() => setIndoorQty((v) => Math.max(0, v - 1))}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-sm font-extrabold">
                          {indoorQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIndoorQty((v) => Math.min(32, v + 1))}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {indoorOptions.length > 0 ? (
                      indoorQty > 0 ? (
                        <div className="space-y-1.5">
                          {Array.from({ length: indoorQty }).map((_, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <span className="w-6 text-[10.5px] font-bold text-slate-400 shrink-0 text-center">
                                #{idx + 1}
                              </span>
                              <select
                                value={indoorSelections[idx] ?? pickDefault(indoorOptions)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setIndoorSelections((prev) => {
                                    const next = [...prev];
                                    next[idx] = val;
                                    return next;
                                  });
                                }}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                              >
                                {indoorOptions.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label} —{" "}
                                    {opt.hide_price
                                      ? "Hubungi Admin"
                                      : fmtMoney(opt.price, currency)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">
                          Klik + untuk menambahkan kamera indoor.
                        </p>
                      )
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">
                        Belum ada kamera indoor terdaftar untuk sistem ini.
                      </p>
                    )}
                  </div>

                  {/* Kamera Outdoor */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Camera className="w-4 h-4 text-slate-700" />
                        <span className="text-xs font-extrabold text-slate-800">
                          Kamera Outdoor
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1.5 bg-white rounded-xl border border-slate-200 p-0.5">
                        <button
                          type="button"
                          onClick={() => setOutdoorQty((v) => Math.max(0, v - 1))}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center text-sm font-extrabold">
                          {outdoorQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOutdoorQty((v) => Math.min(32, v + 1))}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {outdoorOptions.length > 0 ? (
                      outdoorQty > 0 ? (
                        <div className="space-y-1.5">
                          {Array.from({ length: outdoorQty }).map((_, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <span className="w-6 text-[10.5px] font-bold text-slate-400 shrink-0 text-center">
                                #{idx + 1}
                              </span>
                              <select
                                value={outdoorSelections[idx] ?? pickDefault(outdoorOptions)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setOutdoorSelections((prev) => {
                                    const next = [...prev];
                                    next[idx] = val;
                                    return next;
                                  });
                                }}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                              >
                                {outdoorOptions.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label} —{" "}
                                    {opt.hide_price
                                      ? "Hubungi Admin"
                                      : fmtMoney(opt.price, currency)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic">
                          Klik + untuk menambahkan kamera outdoor.
                        </p>
                      )
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">
                        Belum ada kamera outdoor terdaftar untuk sistem ini.
                      </p>
                    )}
                  </div>
                </div>

                {/* Auto DVR/NVR */}
                {recorderOptions.length > 0 && totalCameras > 0 && (
                  <div className="p-3.5 rounded-xl bg-brand-light/40 border border-brand/15 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-brand-active">
                        Recorder {system === "ip" ? "NVR" : "DVR"} (Rekomendasi:{" "}
                        {recommendedCh} Channel)
                      </span>
                      {recorderManual && (
                        <button
                          type="button"
                          onClick={() => setRecorderManual(false)}
                          className="text-[10.5px] font-bold text-brand hover:underline"
                        >
                          Pakai Rekomendasi Otomatis
                        </button>
                      )}
                    </div>
                    <select
                      value={recorderItemId}
                      onChange={(e) => {
                        setRecorderItemId(e.target.value);
                        setRecorderManual(true);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      {recorderOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.channel_capacity ? `[${opt.channel_capacity} CH] ` : ""}
                          {opt.label} —{" "}
                          {opt.hide_price
                            ? "Hubungi Admin"
                            : fmtMoney(opt.price, currency)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </section>

              {/* LANGKAH 3: Panjang Kabel, Hardisk & Jasa */}
              <section className="bg-white rounded-2xl shadow-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-brand text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-800">
                      Kabel, Hardisk & Jasa Instalasi
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Sesuaikan panjang tarikan kabel & kapasitas penyimpanan rekaman
                    </p>
                  </div>
                </div>

                {/* Kabel */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                      <Cable className="w-4 h-4 text-brand" /> Panjang Kabel
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        value={cableMeters}
                        onChange={(e) =>
                          setCableMeters(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-20 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-extrabold text-right"
                      />
                      <span className="text-xs text-slate-500 font-semibold">meter</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={500}
                    step={5}
                    value={Math.min(500, cableMeters)}
                    onChange={(e) => setCableMeters(Number(e.target.value))}
                    className="w-full accent-[#c94c52]"
                  />
                  {cableOptions.length > 0 && (
                    <select
                      value={cableItemId}
                      onChange={(e) => setCableItemId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      {cableOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label} —{" "}
                          {opt.hide_price
                            ? "Hubungi Admin"
                            : `${fmtMoney(opt.price, currency)} / ${opt.unit}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Hardisk */}
                {hddOptions.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                        <HardDrive className="w-4 h-4 text-brand" /> Kapasitas Hardisk (HDD)
                      </span>
                      {recordingEstimate && (
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          {recordingEstimate}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHddItemId("")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                          hddItemId === ""
                            ? "border-brand bg-brand text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        Tanpa HDD
                      </button>
                      {hddOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setHddItemId(opt.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                            hddItemId === opt.id
                              ? "border-brand bg-brand text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {opt.storage_tb ? `${opt.storage_tb} TB` : opt.label}
                          {!opt.hide_price && (
                            <span className="ml-1 opacity-80 font-normal">
                              ({fmtMoney(opt.price, currency)})
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Jasa Instalasi */}
                {installOptions.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-xs font-extrabold text-slate-800 inline-flex items-center gap-1.5">
                        <Wrench className="w-4 h-4 text-brand" /> Sertakan Jasa Instalasi &
                        Setting ({totalCameras} titik)
                      </span>
                      <input
                        type="checkbox"
                        checked={includeInstall}
                        onChange={(e) => setIncludeInstall(e.target.checked)}
                        className="w-4 h-4 accent-[#c94c52]"
                      />
                    </label>
                    {includeInstall && (
                      <select
                        value={installItemId}
                        onChange={(e) => setInstallItemId(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                      >
                        {installOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label} —{" "}
                            {opt.hide_price
                              ? "Hubungi Admin"
                              : `${fmtMoney(opt.price, currency)} / ${opt.unit}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </section>

              {/* LANGKAH 4: Komponen Tambahan (Fleksibel) */}
              <section className="bg-white rounded-2xl shadow-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-brand text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    4
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-800">
                      Komponen Tambahan (Opsional)
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Centang monitor, pipa conduit, power supply, atau barang katalog lain
                    </p>
                  </div>
                </div>

                {addonOptions.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {addonOptions.map((ad) => {
                      const enabled = Boolean(addonEnabled[ad.id]);
                      const qty = computeAddonQty(ad);
                      const slotLabel = RAB_SLOT_MAP.get(ad.slot)?.shortLabel;
                      return (
                        <div
                          key={ad.id}
                          className={`p-3 rounded-xl border transition ${
                            enabled
                              ? "border-brand bg-brand-light/40"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={(e) =>
                                setAddonEnabled((prev) => ({
                                  ...prev,
                                  [ad.id]: e.target.checked,
                                }))
                              }
                              className="w-4 h-4 mt-0.5 accent-[#c94c52] shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 leading-snug">
                                {ad.label}
                              </p>
                              <p className="text-[10.5px] text-slate-500 mt-0.5">
                                {slotLabel && `${slotLabel} • `}
                                {ad.hide_price
                                  ? "Hubungi Admin"
                                  : `${fmtMoney(ad.price, currency)} / ${ad.unit}`}
                              </p>
                              {ad.note && (
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  {ad.note}
                                </p>
                              )}
                            </div>
                          </label>

                          {enabled && (
                            <div className="flex items-center justify-end gap-1.5 mt-2 pt-2 border-t border-slate-200/70">
                              <span className="text-[10.5px] text-slate-500 mr-auto">
                                Jumlah ({ad.unit}):
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setAddonQtys((prev) => ({
                                    ...prev,
                                    [ad.id]: Math.max(1, qty - 1),
                                  }))
                                }
                                className="w-6 h-6 rounded-md bg-white border border-slate-200 flex items-center justify-center"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-8 text-center text-xs font-extrabold">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setAddonQtys((prev) => ({
                                    ...prev,
                                    [ad.id]: qty + 1,
                                  }))
                                }
                                className="w-6 h-6 rounded-md bg-white border border-slate-200 flex items-center justify-center"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pilih produk bebas dari katalog publik */}
                {catalogExtras.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-700">
                      Tambah Item Lain dari Katalog
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={extraPickerId}
                        onChange={(e) => setExtraPickerId(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        <option value="">-- Pilih produk katalog --</option>
                        {catalogExtras.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.category_name}] {p.name} —{" "}
                            {p.hide_price
                              ? "Hubungi Admin"
                              : `${fmtMoney(p.selling_price, currency)} / ${p.unit}`}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddExtraProduct}
                        disabled={!extraPickerId}
                        className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold disabled:opacity-40 inline-flex items-center justify-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah
                      </button>
                    </div>

                    {extraItems.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {extraItems.map((ex) => {
                          const prod = catalogExtras.find((p) => p.id === ex.productId);
                          if (!prod) return null;
                          return (
                            <div
                              key={ex.productId}
                              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 truncate">
                                  {prod.name}
                                </p>
                                <p className="text-[10.5px] text-slate-500">
                                  {prod.hide_price
                                    ? "Hubungi Admin"
                                    : `${fmtMoney(prod.selling_price, currency)} / ${prod.unit}`}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExtraItems((prev) =>
                                      prev.map((p) =>
                                        p.productId === ex.productId
                                          ? { ...p, qty: Math.max(1, p.qty - 1) }
                                          : p
                                      )
                                    )
                                  }
                                  className="w-6 h-6 rounded-md bg-white border border-slate-200 flex items-center justify-center"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-7 text-center text-xs font-extrabold">
                                  {ex.qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExtraItems((prev) =>
                                      prev.map((p) =>
                                        p.productId === ex.productId
                                          ? { ...p, qty: p.qty + 1 }
                                          : p
                                      )
                                    )
                                  }
                                  className="w-6 h-6 rounded-md bg-white border border-slate-200 flex items-center justify-center"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExtraItems((prev) =>
                                      prev.filter((p) => p.productId !== ex.productId)
                                    )
                                  }
                                  className="w-6 h-6 rounded-md hover:bg-red-50 text-slate-400 hover:text-red-500 flex items-center justify-center ml-0.5"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>

            {/* PANEL KANAN — Sticky Ringkasan RAB Live (Desktop) */}
            <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 lg:sticky lg:top-[84px]">
              <div className="bg-white rounded-2xl shadow-card border border-slate-100 p-5 space-y-3">
                <h3 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-brand" /> Ringkasan Estimasi RAB
                </h3>
                {renderSummaryBody()}
              </div>
            </aside>
          </div>
        )}

        {/* Tampilan Cetak A4 Khusus RAB */}
        <section className="hidden print:block print-section space-y-4">
          <div className="grid grid-cols-4 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-[10px]">
            <div>
              <p className="text-slate-500 uppercase text-[8.5px] font-bold">Lokasi</p>
              <p className="font-bold text-slate-800">{activeLocation.label}</p>
            </div>
            <div>
              <p className="text-slate-500 uppercase text-[8.5px] font-bold">Sistem</p>
              <p className="font-bold text-slate-800">
                {system === "ip" ? "IP Camera (NVR/PoE)" : "Analog (DVR)"}
              </p>
            </div>
            <div>
              <p className="text-slate-500 uppercase text-[8.5px] font-bold">Kamera</p>
              <p className="font-bold text-slate-800">
                {indoorQty} In + {outdoorQty} Out ({totalCameras} Titik)
              </p>
            </div>
            <div>
              <p className="text-slate-500 uppercase text-[8.5px] font-bold">
                Kabel / HDD
              </p>
              <p className="font-bold text-slate-800">
                {cableMeters} m / {selectedHdd?.label ?? "Tanpa HDD"}
              </p>
            </div>
          </div>

          <table className="w-full text-left border-collapse text-[10px]">
            <thead>
              <tr className="bg-[#fbecef] text-[#963036] font-bold uppercase text-[9px]">
                <th className="py-2 px-2 border border-slate-300 w-8 text-center">No</th>
                <th className="py-2 px-2.5 border border-slate-300 w-[18%]">Kategori</th>
                <th className="py-2 px-2.5 border border-slate-300">Uraian Barang / Jasa</th>
                <th className="py-2 px-2 border border-slate-300 w-[12%] text-center">Qty</th>
                <th className="py-2 px-2.5 border border-slate-300 w-[16%] text-right">
                  Harga Satuan
                </th>
                <th className="py-2 px-2.5 border border-slate-300 w-[17%] text-right">
                  Subtotal
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((ln, idx) => (
                <tr
                  key={idx}
                  className={idx % 2 === 1 ? "bg-slate-50/70" : "bg-white"}
                >
                  <td className="py-1.5 px-2 border border-slate-300 text-center text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="py-1.5 px-2.5 border border-slate-300 text-slate-600 text-[9px]">
                    {ln.group}
                  </td>
                  <td className="py-1.5 px-2.5 border border-slate-300 font-semibold text-slate-800">
                    {ln.label}
                  </td>
                  <td className="py-1.5 px-2 border border-slate-300 text-center whitespace-nowrap">
                    {formatDays(ln.qty)} {ln.unit}
                  </td>
                  <td className="py-1.5 px-2.5 border border-slate-300 text-right whitespace-nowrap">
                    {ln.hidePrice ? "Hubungi Admin" : fmtMoney(ln.unitPrice, currency)}
                  </td>
                  <td className="py-1.5 px-2.5 border border-slate-300 text-right font-bold whitespace-nowrap">
                    {ln.hidePrice ? "Hubungi Admin" : fmtMoney(ln.lineTotal, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#fbecef] text-[#963036]">
                <td
                  colSpan={5}
                  className="py-2.5 px-2.5 border border-slate-300 text-right font-extrabold uppercase text-[10px]"
                >
                  Total Estimasi RAB
                </td>
                <td className="py-2.5 px-2.5 border border-slate-300 text-right font-extrabold text-[12px] whitespace-nowrap">
                  {fmtMoney(totalKnown, currency)}
                </td>
              </tr>
            </tfoot>
          </table>

          {hiddenPriceCount > 0 && (
            <p className="text-[9.5px] font-semibold text-amber-800">
              Catatan: Terdapat {hiddenPriceCount} item berstatus &ldquo;Hubungi Admin&rdquo;
              yang belum termasuk dalam total estimasi di atas.
            </p>
          )}

          <p className="text-[9px] text-slate-500">
            * Dokumen ini adalah estimasi awal otomatis dari katalog{" "}
            {store.store_name}. Harga dan kebutuhan material akhir dapat disesuaikan setelah
            survei lokasi.
          </p>
        </section>

        {/* Footer Khusus Print */}
        <footer className="hidden print:flex items-center justify-between gap-4 pt-3 mt-4 border-t border-slate-300 text-[9px] text-slate-500">
          <div>
            <p className="font-bold text-slate-700">{store.store_name}</p>
            <p className="mt-0.5">{STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-semibold text-slate-700">
              Konfirmasi & Survei: WA {store.phone || STORE_WA_NUMBER}
            </p>
          </div>
        </footer>
      </main>

      {/* Sticky Bottom Summary Bar (Khusus HP & Tablet < lg) */}
      <div className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-white border-t border-slate-200 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] px-4 py-3 flex items-center justify-between gap-3 no-print">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Estimasi RAB ({totalCameras} Kamera)
          </p>
          <p className="text-base font-extrabold text-brand-active truncate">
            {fmtMoney(totalKnown, currency)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 shadow-sm"
        >
          Rincian <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Sheet Drawer Rincian RAB (HP) */}
      {mobileSheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/50 backdrop-blur-[1px] flex items-end no-print">
          <div
            className="w-full bg-white rounded-t-3xl p-5 max-h-[88vh] overflow-y-auto catalog-panel-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
                <Calculator className="w-4 h-4 text-brand" /> Ringkasan Estimasi RAB
              </h3>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSummaryBody(true)}
          </div>
        </div>
      )}
    </div>
  );
}
