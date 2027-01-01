"use client";

import { useMemo, useState } from "react";
import {
  Calculator,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtMoney,
  formatThousandInput,
  parseDecimalInput,
  parseThousandInput,
  sanitizeDecimalInput,
} from "@/lib/format";
import {
  RAB_QTY_MODE_OPTIONS,
  RAB_SLOTS,
  RAB_SLOT_MAP,
} from "@/lib/rab";
import { ProductPicker } from "@/components/inventory/product-picker";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type {
  CurrencySymbol,
  Product,
  RabItem,
  RabQtyMode,
  RabSlot,
  RabSystemType,
} from "@/types/database";

interface RabManagerProps {
  initialItems: RabItem[];
  products: Product[];
  currency: CurrencySymbol;
  storeName: string;
  origin: string;
  canEdit: boolean;
  migrationPending?: boolean;
  onCopyLink: (path: string, label: string) => void;
  makeWaShare: (path: string, title: string) => string;
}

const SYSTEM_LABELS: Record<RabSystemType, string> = {
  analog: "Analog",
  ip: "IP Camera",
  both: "Semua Sistem",
};

const QTY_MODE_BADGES: Record<RabQtyMode, string> = {
  fixed: "Tetap",
  per_camera: "× Kamera",
  per_conduit_3m: "÷ 3m Kabel",
  manual: "Manual",
};

export function RabManager({
  initialItems,
  products,
  currency,
  origin,
  canEdit,
  migrationPending = false,
  onCopyLink,
  makeWaShare,
}: RabManagerProps) {
  const [items, setItems] = useState<RabItem[]>(initialItems);
  const [groupFilter, setGroupFilter] = useState<"all" | "core" | "addon">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RabItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RabItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [slot, setSlot] = useState<RabSlot>("camera_indoor");
  const [productId, setProductId] = useState<string>("");
  const [customLabel, setCustomLabel] = useState("");
  const [unit, setUnit] = useState("unit");
  const [manualPrice, setManualPrice] = useState("");
  const [systemType, setSystemType] = useState<RabSystemType>("analog");
  const [channelCapacity, setChannelCapacity] = useState("");
  const [storageTb, setStorageTb] = useState("");
  const [defaultQtyMode, setDefaultQtyMode] = useState<RabQtyMode>("manual");
  const [defaultQty, setDefaultQty] = useState("1");
  const [note, setNote] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState("0");

  const fullUrl = (path: string) => (origin ? `${origin}${path}` : path);

  const selectedProduct = useMemo(
    () => (productId ? products.find((p) => p.id === productId) ?? null : null),
    [productId, products]
  );

  const openCreate = (presetSlot: RabSlot = "camera_indoor") => {
    const meta = RAB_SLOT_MAP.get(presetSlot);
    setEditing(null);
    setSlot(presetSlot);
    setProductId("");
    setCustomLabel("");
    setUnit(meta?.defaultUnit ?? "unit");
    setManualPrice("");
    setSystemType(meta?.defaultSystem ?? "both");
    setChannelCapacity(
      presetSlot === "recorder_analog" || presetSlot === "recorder_ip" ? "4" : ""
    );
    setStorageTb(presetSlot === "hdd" ? "1" : "");
    setDefaultQtyMode(meta?.defaultQtyMode ?? "fixed");
    setDefaultQty("1");
    setNote("");
    setIsDefault(false);
    setIsActive(true);
    setSortOrder(String(items.length));
    setModalOpen(true);
  };

  const openEdit = (item: RabItem) => {
    setEditing(item);
    setSlot(item.slot);
    setProductId(item.product_id ?? "");
    setCustomLabel(item.custom_label ?? "");
    setUnit(item.unit || item.products?.unit || "unit");
    setManualPrice(
      item.manual_price > 0 ? formatThousandInput(String(Math.round(item.manual_price))) : ""
    );
    setSystemType(item.system_type ?? "both");
    setChannelCapacity(item.channel_capacity ? String(item.channel_capacity) : "");
    setStorageTb(item.storage_tb ? String(item.storage_tb) : "");
    setDefaultQtyMode(item.default_qty_mode ?? "manual");
    setDefaultQty(String(item.default_qty ?? 1));
    setNote(item.note ?? "");
    setIsDefault(Boolean(item.is_default));
    setIsActive(Boolean(item.is_active));
    setSortOrder(String(item.sort_order ?? 0));
    setModalOpen(true);
  };

  const handleSlotChange = (nextSlot: RabSlot) => {
    setSlot(nextSlot);
    if (!editing) {
      const meta = RAB_SLOT_MAP.get(nextSlot);
      if (meta) {
        if (!selectedProduct) setUnit(meta.defaultUnit);
        setSystemType(meta.defaultSystem);
        setDefaultQtyMode(meta.defaultQtyMode);
      }
      if (nextSlot === "recorder_analog" || nextSlot === "recorder_ip") {
        setChannelCapacity((prev) => prev || "4");
      } else {
        setChannelCapacity("");
      }
      if (nextSlot === "hdd") {
        setStorageTb((prev) => prev || "1");
      } else {
        setStorageTb("");
      }
    }
  };

  const handleProductPick = (pid: string) => {
    setProductId(pid);
    const prod = products.find((p) => p.id === pid);
    if (prod) {
      setUnit(prod.unit || RAB_SLOT_MAP.get(slot)?.defaultUnit || "unit");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId && !customLabel.trim()) {
      toast.error("Pilih produk dari katalog atau isi nama label manual.");
      return;
    }
    const isRecorder = slot === "recorder_analog" || slot === "recorder_ip";
    const isHdd = slot === "hdd";
    const chVal = isRecorder ? Number(channelCapacity) || null : null;
    const tbVal = isHdd ? parseDecimalInput(storageTb) || null : null;

    if (isRecorder && !chVal) {
      toast.error("Isi kapasitas channel DVR/NVR (mis. 4, 8, 16, atau 32).");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const payload = {
      product_id: productId || null,
      slot,
      system_type: systemType,
      channel_capacity: chVal,
      storage_tb: tbVal,
      custom_label: customLabel.trim(),
      unit: unit.trim() || RAB_SLOT_MAP.get(slot)?.defaultUnit || "unit",
      manual_price: productId ? 0 : parseThousandInput(manualPrice),
      default_qty_mode: defaultQtyMode,
      default_qty: Math.max(0, parseDecimalInput(defaultQty) || 1),
      note: note.trim(),
      is_default: isDefault,
      is_active: isActive,
      sort_order: Number(sortOrder) || 0,
    };

    const query = editing
      ? supabase
          .from("rab_items")
          .update(payload)
          .eq("id", editing.id)
          .select(
            "*, products(id, sku, name, unit, selling_price, hide_price, image_url, is_active)"
          )
          .single()
      : supabase
          .from("rab_items")
          .insert(payload)
          .select(
            "*, products(id, sku, name, unit, selling_price, hide_price, image_url, is_active)"
          )
          .single();

    const { data, error } = await query;
    setSaving(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    const saved = data as RabItem;
    setItems((prev) =>
      editing
        ? prev.map((it) => (it.id === saved.id ? saved : it))
        : [...prev, saved]
    );
    toast.success(editing ? "Komponen RAB diperbarui!" : "Komponen RAB ditambahkan!");
    setModalOpen(false);
  };

  const handleToggleActive = async (item: RabItem) => {
    const supabase = createClient();
    const { error } = await supabase
      .from("rab_items")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);
    if (error) toast.error(error.message);
    else {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, is_active: !it.is_active } : it))
      );
      toast.success(
        !item.is_active ? "Komponen diaktifkan di Simulasi RAB" : "Komponen disembunyikan"
      );
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error } = await supabase.from("rab_items").delete().eq("id", deleteTarget.id);
    if (error) toast.error(error.message);
    else {
      setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id));
      toast.success("Komponen RAB dihapus");
    }
    setDeleteTarget(null);
  };

  const visibleSlots = useMemo(
    () =>
      RAB_SLOTS.filter((s) =>
        groupFilter === "all" ? true : s.group === groupFilter
      ),
    [groupFilter]
  );

  const itemsBySlot = useMemo(() => {
    const map = new Map<RabSlot, RabItem[]>();
    for (const it of items) {
      const list = map.get(it.slot) ?? [];
      list.push(it);
      map.set(it.slot, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    }
    return map;
  }, [items]);

  const activeMeta = RAB_SLOT_MAP.get(slot);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
      {migrationPending && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <strong>Catatan:</strong> jalankan file migrasi{" "}
          <code className="font-mono font-bold">
            supabase/migrations/0009_rab_simulator.sql
          </code>{" "}
          sekali di Supabase SQL Editor untuk mengaktifkan mapping produk Simulasi RAB.
        </div>
      )}

      {/* Share Bar Simulasi RAB */}
      <div className="p-4 sm:p-5 rounded-2xl bg-brand-light flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-brand-active inline-flex items-center gap-1.5">
            <Calculator className="w-3.5 h-3.5" /> Link Publik Simulasi RAB Pemasangan
          </span>
          <p className="text-xs sm:text-sm font-bold text-slate-800">
            Pelanggan bisa menghitung estimasi pemasangan CCTV mandiri & kirim ke WA
          </p>
          <p className="text-xs font-mono text-brand-active break-all">
            {fullUrl("/katalog/simulasi-rab")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCopyLink("/katalog/simulasi-rab", "Simulasi RAB")}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-xs inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> Salin Link
          </button>
          <a
            href={makeWaShare("/katalog/simulasi-rab", "Simulasi RAB Pemasangan CCTV")}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" /> Kirim WA
          </a>
          <a
            href="/katalog/simulasi-rab"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Buka Preview
          </a>
        </div>
      </div>

      {/* Filter & Tambah */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `Semua Slot (${items.length})` },
              {
                id: "core",
                label: "Komponen Utama",
              },
              {
                id: "addon",
                label: "Komponen Tambahan (Fleksibel)",
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setGroupFilter(f.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                groupFilter === f.id
                  ? "bg-brand text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {canEdit && !migrationPending && (
          <button
            type="button"
            onClick={() => openCreate(groupFilter === "addon" ? "addon_other" : "camera_indoor")}
            className="px-3.5 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" /> Tambah Komponen RAB
          </button>
        )}
      </div>

      {/* Daftar Slot Mapping */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 pb-4">
        {visibleSlots.map((meta) => {
          const list = itemsBySlot.get(meta.slot) ?? [];
          return (
            <div
              key={meta.slot}
              className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-extrabold text-sm text-slate-800">{meta.label}</h4>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold ${
                        meta.group === "core"
                          ? "bg-brand-light text-brand-active"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {meta.group === "core" ? "Utama" : "Tambahan"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{meta.description}</p>
                </div>
                {canEdit && !migrationPending && (
                  <button
                    type="button"
                    onClick={() => openCreate(meta.slot)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-brand-light text-slate-600 hover:text-brand-active text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition"
                  >
                    <Plus className="w-3 h-3" /> Tambah
                  </button>
                )}
              </div>

              {list.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2 px-3 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                  Belum ada item dipetakan untuk slot ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {list.map((it) => {
                    const label = it.custom_label || it.products?.name || "Item";
                    const livePrice = it.products
                      ? Number(it.products.selling_price) || 0
                      : Number(it.manual_price) || 0;
                    const unitStr = it.unit || it.products?.unit || "unit";
                    const isHiddenPrice = Boolean(it.products?.hide_price);
                    return (
                      <div
                        key={it.id}
                        className={`p-2.5 rounded-xl border flex items-start justify-between gap-2 ${
                          it.is_active
                            ? "bg-slate-50/70 border-slate-200"
                            : "bg-slate-100/70 border-dashed border-slate-300 opacity-65"
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-bold text-slate-800 leading-snug">
                            {label}
                          </p>
                          <div className="flex flex-wrap items-center gap-1 text-[10px]">
                            <span className="px-1.5 py-0.5 rounded-sm bg-white border border-slate-200 text-slate-600 font-semibold">
                              {SYSTEM_LABELS[it.system_type]}
                            </span>
                            {it.channel_capacity && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-sky-50 text-sky-700 font-bold">
                                {it.channel_capacity} CH
                              </span>
                            )}
                            {it.storage_tb && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-indigo-50 text-indigo-700 font-bold">
                                {it.storage_tb} TB
                              </span>
                            )}
                            {meta.group === "addon" && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-slate-200/70 text-slate-600 font-semibold">
                                {QTY_MODE_BADGES[it.default_qty_mode]}
                              </span>
                            )}
                            {it.is_default && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-emerald-50 text-emerald-700 font-bold">
                                Default
                              </span>
                            )}
                            {isHiddenPrice && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-amber-50 text-amber-700 font-bold">
                                Hide Price
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-extrabold text-brand-active">
                            {isHiddenPrice
                              ? "Hubungi Admin (harga disembunyikan di katalog)"
                              : `${fmtMoney(livePrice, currency)} / ${unitStr}`}
                            {it.products?.sku && (
                              <span className="ml-1.5 font-mono font-normal text-[10px] text-slate-400">
                                ({it.products.sku})
                              </span>
                            )}
                          </p>
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(it)}
                              title={it.is_active ? "Sembunyikan" : "Tampilkan"}
                              className="w-7 h-7 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center"
                            >
                              {it.is_active ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(it)}
                              title="Edit"
                              className="w-7 h-7 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(it)}
                              title="Hapus"
                              className="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Tambah/Edit Komponen RAB */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Komponen Simulasi RAB" : "Tambah Komponen Simulasi RAB"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Slot Komponen *
              </label>
              <select
                value={slot}
                onChange={(e) => handleSlotChange(e.target.value as RabSlot)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <optgroup label="Komponen Utama">
                  {RAB_SLOTS.filter((s) => s.group === "core").map((s) => (
                    <option key={s.slot} value={s.slot}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Komponen Tambahan (Fleksibel)">
                  {RAB_SLOTS.filter((s) => s.group === "addon").map((s) => (
                    <option key={s.slot} value={s.slot}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
              </select>
              {activeMeta && (
                <p className="text-[10.5px] text-slate-400 mt-1">{activeMeta.description}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kompatibel Sistem
              </label>
              <select
                value={systemType}
                onChange={(e) => setSystemType(e.target.value as RabSystemType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="both">Semua (Analog & IP)</option>
                <option value="analog">Khusus Analog (DVR)</option>
                <option value="ip">Khusus IP Camera (NVR)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Ambil dari Produk Katalog (opsional — kosongkan jika item manual/jasa)
            </label>
            <ProductPicker
              products={products}
              value={productId || null}
              currency={currency}
              onChange={handleProductPick}
              placeholder="Kosongkan untuk input manual — atau cari nama/SKU barang..."
            />
            {selectedProduct?.hide_price && (
              <p className="text-[11px] text-amber-700 mt-1">
                Produk ini sedang memakai <strong>Hide Price</strong> di katalog — di
                Simulasi RAB akan tampil sebagai &ldquo;Hubungi Admin&rdquo;.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Label Tampilan {!productId && "*"}
              </label>
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder={selectedProduct?.name || "Mis. Jasa Tarik Kabel / Pipa Conduit 3m"}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Satuan
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="unit / meter"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Urutan
              </label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {!productId && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Harga Satuan Manual (Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={manualPrice}
                onChange={(e) => setManualPrice(formatThousandInput(e.target.value))}
                placeholder="Mis. 250.000"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          )}

          {(slot === "recorder_analog" || slot === "recorder_ip") && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kapasitas Channel *
              </label>
              <select
                value={channelCapacity}
                onChange={(e) => setChannelCapacity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="4">4 Channel (1–4 kamera)</option>
                <option value="8">8 Channel (5–8 kamera)</option>
                <option value="16">16 Channel (9–16 kamera)</option>
                <option value="32">32 Channel (17–32 kamera)</option>
              </select>
            </div>
          )}

          {slot === "hdd" && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kapasitas Hardisk (TB) — untuk estimasi hari rekaman
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={storageTb}
                onChange={(e) => setStorageTb(sanitizeDecimalInput(e.target.value))}
                placeholder="Contoh: 0.5, 1, 2, 4, 6"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          )}

          {activeMeta?.group === "addon" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Perhitungan Qty Otomatis
                </label>
                <select
                  value={defaultQtyMode}
                  onChange={(e) => setDefaultQtyMode(e.target.value as RabQtyMode)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {RAB_QTY_MODE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Qty Awal
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={defaultQty}
                  onChange={(e) => setDefaultQty(sanitizeDecimalInput(e.target.value))}
                  placeholder="1"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Catatan Singkat (opsional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. Panjang per batang 2.9 meter / Sudah termasuk instalasi"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="rounded border-slate-300 text-brand"
              />
              Jadikan pilihan default
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-brand"
              />
              Aktif di Simulasi RAB
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-bold bg-brand text-white disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Komponen"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Komponen RAB"
        message={`Hapus "${deleteTarget?.custom_label || deleteTarget?.products?.name}" dari daftar Simulasi RAB? Produk asli di Manajemen Barang tidak ikut terhapus.`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
