import { getAppContext } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAppContext();

  return (
    <AppShell
      profile={ctx.profile}
      branches={ctx.branches}
      activeBranchId={ctx.activeBranchId}
      settings={ctx.settings}
    >
      {children}
    </AppShell>
  );
}
