import { requireRole } from "@/lib/auth";
import { BranchesClient } from "@/components/branches/branches-client";

export default async function BranchesPage() {
  const ctx = await requireRole(["owner", "admin"]);
  return <BranchesClient initialBranches={ctx.branches} role={ctx.profile.role} />;
}
