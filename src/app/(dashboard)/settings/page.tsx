import type { Metadata } from "next";
import { getAppContext } from "@/lib/auth";
import { SettingsClient } from "@/components/settings/settings-client";

export const metadata: Metadata = { title: "Pengaturan" };

export default async function SettingsPage() {
  const ctx = await getAppContext();
  return <SettingsClient profile={ctx.profile} settings={ctx.settings} />;
}
