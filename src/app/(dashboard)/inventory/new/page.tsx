import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProductForm } from "@/components/inventory/product-form";
import type { Category } from "@/types/database";

export const metadata: Metadata = { title: "Input Barang" };

export default async function NewProductPage() {
  const ctx = await requireRole(["owner", "admin", "gudang"]);
  const supabase = await createClient();
  const { data: categories } = await supabase
    .from("categories")
    .select("*")
    .order("name", { ascending: true });

  return (
    <ProductForm
      categories={(categories ?? []) as Category[]}
      branches={ctx.branches}
      activeBranchId={ctx.activeBranchId}
      currency={ctx.settings.currency}
    />
  );
}
