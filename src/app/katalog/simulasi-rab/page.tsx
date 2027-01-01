import type { Metadata } from "next";
import { getPublicRabData } from "@/lib/catalog";
import { RabSimulatorView } from "@/components/catalog/rab-simulator-view";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { store } = await getPublicRabData();
  const title = `Simulasi RAB Pemasangan CCTV — ${store.store_name}`;
  const description = `Hitung estimasi biaya pemasangan CCTV sesuai jenis lokasi, jumlah kamera, kabel, hardisk, dan komponen tambahan langsung dari katalog ${store.store_name}.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: ["/logo-in-tech.png"],
    },
  };
}

export default async function PublicRabSimulatorPage() {
  const { store, rabItems, catalogExtras } = await getPublicRabData();

  return (
    <RabSimulatorView
      store={store}
      rabItems={rabItems}
      catalogExtras={catalogExtras}
    />
  );
}
