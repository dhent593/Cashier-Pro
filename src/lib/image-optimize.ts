"use client";

export interface OptimizedImageResult {
  file: File;
  originalSize: number;
  optimizedSize: number;
  width: number;
  height: number;
}

export interface OptimizeImageOptions {
  targetWidth: number;
  targetHeight: number;
  quality?: number;
  maxInputBytes?: number;
  /** Latar putih bila gambar transparan / format JPG */
  backgroundColor?: string;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("File gambar tidak dapat dibaca."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality));
}

/**
 * Auto center-crop & kompres gambar di browser ke format WebP ringan
 * sebelum diunggah ke Supabase Storage (hemat storage & cepat dimuat).
 */
export async function optimizeAndCropImage(
  file: File,
  options: OptimizeImageOptions
): Promise<OptimizedImageResult> {
  const {
    targetWidth,
    targetHeight,
    quality = 0.8,
    maxInputBytes = 10 * 1024 * 1024,
    backgroundColor = "#ffffff",
  } = options;

  if (!["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(file.type)) {
    throw new Error("Format gambar harus JPG, PNG, atau WebP.");
  }
  if (file.size > maxInputBytes) {
    throw new Error(`Ukuran file asli maksimal ${formatBytes(maxInputBytes)}.`);
  }

  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error("Dimensi gambar tidak valid.");
  }

  // Hitung crop tengah (center-crop / object-cover)
  const targetRatio = targetWidth / targetHeight;
  const srcRatio = srcW / srcH;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcRatio > targetRatio) {
    // Gambar lebih lebar -> potong kiri & kanan
    sw = Math.round(srcH * targetRatio);
    sx = Math.round((srcW - sw) / 2);
  } else if (srcRatio < targetRatio) {
    // Gambar lebih tinggi -> potong atas & bawah
    sh = Math.round(srcW / targetRatio);
    sy = Math.round((srcH - sh) / 2);
  }

  // Jangan upscale berlebihan jika foto asli kecil, cukup pertahankan rasio
  const scale = Math.min(1, sw / targetWidth, sh / targetHeight);
  const outW = Math.max(200, Math.round(targetWidth * (scale < 1 ? scale : 1)));
  const outH = Math.max(200, Math.round(targetHeight * (scale < 1 ? scale : 1)));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak mendukung pemrosesan gambar.");
  }

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  // Prioritaskan WebP (paling hemat & tajam), fallback ke JPEG jika tidak didukung
  let mimeType = "image/webp";
  let ext = "webp";
  let blob = await canvasToBlob(canvas, mimeType, quality);

  if (!blob || blob.type !== "image/webp") {
    mimeType = "image/jpeg";
    ext = "jpg";
    blob = await canvasToBlob(canvas, mimeType, quality);
  }

  // Jika hasil masih > 250 KB, turunkan kualitas sedikit agar selalu ringan
  if (blob && blob.size > 250 * 1024) {
    const smaller = await canvasToBlob(canvas, mimeType, 0.68);
    if (smaller && smaller.size < blob.size) blob = smaller;
  }

  if (!blob) {
    throw new Error("Gagal mengompresi gambar.");
  }

  const baseName = file.name.replace(/\.[^/.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "") || "image";
  const optimizedFile = new File([blob], `${baseName}.${ext}`, {
    type: mimeType,
    lastModified: Date.now(),
  });

  return {
    file: optimizedFile,
    originalSize: file.size,
    optimizedSize: optimizedFile.size,
    width: outW,
    height: outH,
  };
}
