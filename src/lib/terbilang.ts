const SATUAN = [
  "",
  "Satu",
  "Dua",
  "Tiga",
  "Empat",
  "Lima",
  "Enam",
  "Tujuh",
  "Delapan",
  "Sembilan",
  "Sepuluh",
  "Sebelas",
];

function convertInt(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${SATUAN[n - 10]} Belas`;
  if (n < 100) {
    const puluh = Math.floor(n / 10);
    const sisa = n % 10;
    return `${SATUAN[puluh]} Puluh${sisa ? ` ${SATUAN[sisa]}` : ""}`;
  }
  if (n < 200) {
    const sisa = n - 100;
    return `Seratus${sisa ? ` ${convertInt(sisa)}` : ""}`;
  }
  if (n < 1000) {
    const ratus = Math.floor(n / 100);
    const sisa = n % 100;
    return `${SATUAN[ratus]} Ratus${sisa ? ` ${convertInt(sisa)}` : ""}`;
  }
  if (n < 2000) {
    const sisa = n - 1000;
    return `Seribu${sisa ? ` ${convertInt(sisa)}` : ""}`;
  }
  if (n < 1_000_000) {
    const ribu = Math.floor(n / 1000);
    const sisa = n % 1000;
    return `${convertInt(ribu)} Ribu${sisa ? ` ${convertInt(sisa)}` : ""}`;
  }
  if (n < 1_000_000_000) {
    const juta = Math.floor(n / 1_000_000);
    const sisa = n % 1_000_000;
    return `${convertInt(juta)} Juta${sisa ? ` ${convertInt(sisa)}` : ""}`;
  }
  if (n < 1_000_000_000_000) {
    const milyar = Math.floor(n / 1_000_000_000);
    const sisa = n % 1_000_000_000;
    return `${convertInt(milyar)} Miliar${sisa ? ` ${convertInt(sisa)}` : ""}`;
  }
  const triliun = Math.floor(n / 1_000_000_000_000);
  const sisa = n % 1_000_000_000_000;
  return `${convertInt(triliun)} Triliun${sisa ? ` ${convertInt(sisa)}` : ""}`;
}

export function terbilangRupiah(amount: number): string {
  const num = Math.round(Math.abs(Number(amount) || 0));
  if (num === 0) return "Nol Rupiah";
  return `${convertInt(num).replace(/\s+/g, " ").trim()} Rupiah`;
}
