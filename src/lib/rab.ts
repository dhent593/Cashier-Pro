import { fmtMoney, formatDays } from "@/lib/format";
import type { CurrencySymbol, RabQtyMode, RabSlot, RabSystemType } from "@/types/database";

export interface RabSlotMeta {
  slot: RabSlot;
  label: string;
  shortLabel: string;
  group: "core" | "addon";
  description: string;
  defaultUnit: string;
  defaultSystem: RabSystemType;
  defaultQtyMode: RabQtyMode;
}

export const RAB_SLOTS: RabSlotMeta[] = [
  {
    slot: "camera_indoor",
    label: "Kamera Indoor",
    shortLabel: "Indoor",
    group: "core",
    description: "Pilihan kamera dalam ruangan (dome/eyeball).",
    defaultUnit: "unit",
    defaultSystem: "analog",
    defaultQtyMode: "manual",
  },
  {
    slot: "camera_outdoor",
    label: "Kamera Outdoor",
    shortLabel: "Outdoor",
    group: "core",
    description: "Pilihan kamera luar ruangan (bullet/weatherproof).",
    defaultUnit: "unit",
    defaultSystem: "analog",
    defaultQtyMode: "manual",
  },
  {
    slot: "recorder_analog",
    label: "DVR (Recorder Analog)",
    shortLabel: "DVR",
    group: "core",
    description: "Recorder untuk sistem Analog (isi kapasitas 4/8/16/32 CH).",
    defaultUnit: "unit",
    defaultSystem: "analog",
    defaultQtyMode: "fixed",
  },
  {
    slot: "recorder_ip",
    label: "NVR (Recorder IP)",
    shortLabel: "NVR",
    group: "core",
    description: "Recorder untuk sistem IP Camera (isi kapasitas 4/8/16/32 CH).",
    defaultUnit: "unit",
    defaultSystem: "ip",
    defaultQtyMode: "fixed",
  },
  {
    slot: "cable",
    label: "Kabel CCTV",
    shortLabel: "Kabel",
    group: "core",
    description: "Kabel coaxial/RG59+Power atau LAN UTP Cat5e/Cat6 (harga per meter).",
    defaultUnit: "meter",
    defaultSystem: "both",
    defaultQtyMode: "manual",
  },
  {
    slot: "hdd",
    label: "Hardisk / Storage (HDD)",
    shortLabel: "Hardisk",
    group: "core",
    description: "Penyimpanan rekaman (isi kapasitas TB, mis. 0.5, 1, 2, 4).",
    defaultUnit: "unit",
    defaultSystem: "both",
    defaultQtyMode: "fixed",
  },
  {
    slot: "install_service",
    label: "Jasa Instalasi & Setting",
    shortLabel: "Jasa Pasang",
    group: "core",
    description: "Biaya pemasangan & setting per titik kamera.",
    defaultUnit: "titik",
    defaultSystem: "both",
    defaultQtyMode: "per_camera",
  },
  {
    slot: "addon_monitor",
    label: "Monitor / TV Display",
    shortLabel: "Monitor",
    group: "addon",
    description: "Tambahan layar monitor / bracket TV.",
    defaultUnit: "unit",
    defaultSystem: "both",
    defaultQtyMode: "fixed",
  },
  {
    slot: "addon_conduit",
    label: "Pipa Conduit / Ducting",
    shortLabel: "Pipa Conduit",
    group: "addon",
    description: "Pelindung kabel (mis. batang 2.9m / 3m atau per meter).",
    defaultUnit: "batang",
    defaultSystem: "both",
    defaultQtyMode: "per_conduit_3m",
  },
  {
    slot: "addon_power",
    label: "Power Supply / Switch PoE",
    shortLabel: "Power / PoE",
    group: "addon",
    description: "PSU sentral, adaptor, atau switch PoE untuk kamera.",
    defaultUnit: "unit",
    defaultSystem: "both",
    defaultQtyMode: "fixed",
  },
  {
    slot: "addon_connector",
    label: "Konektor / BNC / RJ45 / Jack",
    shortLabel: "Konektor",
    group: "addon",
    description: "Konektor pendukung pemasangan per titik kamera.",
    defaultUnit: "set",
    defaultSystem: "both",
    defaultQtyMode: "per_camera",
  },
  {
    slot: "addon_rack",
    label: "Box Panel / Rack DVR",
    shortLabel: "Box / Rack",
    group: "addon",
    description: "Wallmount rack atau box pengaman DVR/NVR.",
    defaultUnit: "unit",
    defaultSystem: "both",
    defaultQtyMode: "fixed",
  },
  {
    slot: "addon_other",
    label: "Komponen Tambahan Lainnya",
    shortLabel: "Tambahan Lain",
    group: "addon",
    description: "Fleksibel — UPS, router, kabel HDMI, bracket, dll.",
    defaultUnit: "pcs",
    defaultSystem: "both",
    defaultQtyMode: "fixed",
  },
];

export const RAB_SLOT_MAP = new Map<RabSlot, RabSlotMeta>(
  RAB_SLOTS.map((m) => [m.slot, m])
);

export const RAB_ADDON_SLOTS: RabSlot[] = RAB_SLOTS.filter((s) => s.group === "addon").map(
  (s) => s.slot
);

export const RAB_QTY_MODE_OPTIONS: Array<{ value: RabQtyMode; label: string }> = [
  { value: "fixed", label: "Tetap (mis. 1 unit)" },
  { value: "per_camera", label: "Otomatis × jumlah kamera" },
  { value: "per_conduit_3m", label: "Otomatis ÷ 3m panjang kabel" },
  { value: "manual", label: "Diatur manual oleh user" },
];

export interface RabLocationPreset {
  id: string;
  label: string;
  description: string;
  indoor: number;
  outdoor: number;
  cablePerCamera: number;
  hddTb: number;
  recommendedSystem: "analog" | "ip";
}

export const RAB_LOCATION_PRESETS: RabLocationPreset[] = [
  {
    id: "rumah",
    label: "Rumah",
    description: "Hunian pribadi & garasi",
    indoor: 2,
    outdoor: 2,
    cablePerCamera: 15,
    hddTb: 1,
    recommendedSystem: "analog",
  },
  {
    id: "ruko",
    label: "Ruko / Toko",
    description: "Area kasir, etalase & parkir",
    indoor: 2,
    outdoor: 2,
    cablePerCamera: 20,
    hddTb: 1,
    recommendedSystem: "analog",
  },
  {
    id: "kantor",
    label: "Kantor",
    description: "Lobby, ruang kerja & koridor",
    indoor: 6,
    outdoor: 2,
    cablePerCamera: 20,
    hddTb: 2,
    recommendedSystem: "ip",
  },
  {
    id: "gudang",
    label: "Gudang",
    description: "Area loading, rak & gerbang",
    indoor: 2,
    outdoor: 6,
    cablePerCamera: 30,
    hddTb: 2,
    recommendedSystem: "ip",
  },
  {
    id: "sekolah",
    label: "Sekolah",
    description: "Koridor, halaman & gerbang",
    indoor: 8,
    outdoor: 4,
    cablePerCamera: 30,
    hddTb: 4,
    recommendedSystem: "ip",
  },
  {
    id: "lainnya",
    label: "Lainnya",
    description: "Custom bebas sesuai kebutuhan",
    indoor: 2,
    outdoor: 2,
    cablePerCamera: 20,
    hddTb: 1,
    recommendedSystem: "analog",
  },
];

export function recommendChannelCount(totalCameras: number): 4 | 8 | 16 | 32 {
  if (totalCameras <= 4) return 4;
  if (totalCameras <= 8) return 8;
  if (totalCameras <= 16) return 16;
  return 32;
}

/**
 * Estimasi kasar durasi rekaman HDD untuk kamera 2MP H.265 (24/7 standar).
 * ± 20–25 GB per kamera per hari pada bitrate ~2 Mbps (H.265).
 */
export function estimateRecordingDays(storageTb: number, totalCameras: number): string {
  if (storageTb <= 0 || totalCameras <= 0) return "";
  const usableGb = storageTb * 930;
  const minDays = Math.max(1, Math.floor(usableGb / (totalCameras * 28)));
  const maxDays = Math.max(minDays, Math.ceil(usableGb / (totalCameras * 18)));
  if (minDays === maxDays) return `± ${minDays} hari rekaman`;
  return `± ${minDays}–${maxDays} hari rekaman`;
}

export function isRabItemCompatible(
  itemSystem: RabSystemType,
  selectedSystem: "analog" | "ip"
): boolean {
  return itemSystem === "both" || itemSystem === selectedSystem;
}

export interface RabLineSummary {
  group: string;
  label: string;
  qty: number;
  unit: string;
  unitPrice: number;
  hidePrice: boolean;
  lineTotal: number;
}

export function buildRabWhatsAppMessage(params: {
  storeName: string;
  locationLabel: string;
  system: "analog" | "ip";
  indoorQty: number;
  outdoorQty: number;
  cableMeters: number;
  hddLabel: string;
  lines: RabLineSummary[];
  totalKnown: number;
  hiddenPriceCount: number;
  currency: CurrencySymbol;
}): string {
  const {
    storeName,
    locationLabel,
    system,
    indoorQty,
    outdoorQty,
    cableMeters,
    hddLabel,
    lines,
    totalKnown,
    hiddenPriceCount,
    currency,
  } = params;

  const header = [
    `Halo *${storeName}*, saya sudah mencoba *Simulasi RAB Pemasangan CCTV* di web katalog dan ingin berkonsultasi:`,
    "",
    `• Lokasi: *${locationLabel}*`,
    `• Sistem: *${system === "ip" ? "IP Camera (NVR / PoE)" : "Analog (DVR)"}*`,
    `• Jumlah Kamera: *${indoorQty} Indoor + ${outdoorQty} Outdoor (${indoorQty + outdoorQty} Titik)*`,
    `• Estimasi Kabel: *${cableMeters} meter*`,
    `• Hardisk: *${hddLabel || "Tanpa Hardisk"}*`,
    "",
    "*Rincian RAB:*",
  ];

  const body = lines.map((ln) => {
    const pricePart = ln.hidePrice
      ? "Hubungi Admin"
      : `${fmtMoney(ln.lineTotal, currency)}`;
    return `- ${ln.label} (${formatDays(ln.qty)} ${ln.unit}) = ${pricePart}`;
  });

  const footer = [
    "",
    `*Estimasi Total: ${fmtMoney(totalKnown, currency)}*${
      hiddenPriceCount > 0 ? ` (+ ${hiddenPriceCount} item konfirmasi admin)` : ""
    }`,
    "",
    "Mohon info jadwal survei & penawaran resminya. Terima kasih!",
  ];

  return [...header, ...body, ...footer].join("\n");
}
