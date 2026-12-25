import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { VendorsClient } from "@/components/vendors/vendors-client";
import type { Vendor } from "@/types/database";

export const metadata: Metadata = { title: "Vendors" };

export default async function VendorsPage() {
  await requireRole(["owner", "admin", "gudang"]);
  const supabase = await createClient();
  const { data } = await supabase.from("vendors").select("*").order("created_at", { ascending: false });

  return <VendorsClient initialVendors={(data ?? []) as Vendor[]} />;
}
