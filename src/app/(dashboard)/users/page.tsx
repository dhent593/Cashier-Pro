import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { UsersClient } from "@/components/users/users-client";
import type { Profile } from "@/types/database";

export const metadata: Metadata = { title: "User & Karyawan" };

export default async function UsersPage() {
  const ctx = await requireRole(["owner", "admin"]);
  const supabase = await createClient();

  const { data } = await supabase
    .from("profiles")
    .select("*, branches(id, code, name)")
    .order("created_at", { ascending: false });

  return (
    <UsersClient
      initialUsers={(data ?? []) as Profile[]}
      branches={ctx.branches}
      currentUserId={ctx.userId}
      currentRole={ctx.profile.role}
      currentBranchId={ctx.profile.branch_id}
    />
  );
}
