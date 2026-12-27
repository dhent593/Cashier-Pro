import Link from "next/link";
import type { LucideIcon } from "lucide-react";

interface KpiCardProps {
  label: string;
  value: string;
  subLabel?: string;
  title?: string;
  icon: LucideIcon;
  href?: string;
}

export function KpiCard({
  label,
  value,
  subLabel,
  title,
  icon: Icon,
  href,
}: KpiCardProps) {
  const content = (
    <div className={`kpi-card p-5 h-full ${href ? "cursor-pointer" : ""}`}>
      <div className="flex items-start justify-between mb-3 gap-2">
        <span className="text-xs sm:text-sm font-medium text-slate-400">{label}</span>
        <div className="w-9 h-9 rounded-full bg-brand text-white flex items-center justify-center shadow-sm shadow-brand/30 shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div
        className="text-lg sm:text-xl xl:text-2xl font-extrabold text-slate-900 tracking-tight mb-3 tabular-nums break-words leading-tight"
        title={title ?? value}
      >
        {value}
      </div>
      <div className="kpi-line mb-2.5" />
      {subLabel ? (
        <p className="text-[11px] sm:text-xs text-slate-400 font-medium">{subLabel}</p>
      ) : null}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus:outline-none">
        {content}
      </Link>
    );
  }
  return content;
}
