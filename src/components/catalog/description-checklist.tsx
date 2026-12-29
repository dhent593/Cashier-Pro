import { Check } from "lucide-react";

const LIST_MARKER_REGEX = /^\s*(?:[-*•✓✔]|(?:\d+[.)]))\s+/;

export interface ParsedDescription {
  isChecklist: boolean;
  items: string[];
}

export function parseDescriptionChecklist(text?: string | null): ParsedDescription {
  if (!text) return { isChecklist: false, items: [] };
  const rawLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (rawLines.length === 0) return { isChecklist: false, items: [] };

  const hasMarker = rawLines.some((line) => LIST_MARKER_REGEX.test(line));
  const isChecklist = rawLines.length >= 2 || hasMarker;

  const items = isChecklist
    ? rawLines.map((line) => line.replace(LIST_MARKER_REGEX, "").trim()).filter(Boolean)
    : rawLines;

  return { isChecklist, items };
}

interface DescriptionChecklistProps {
  text?: string | null;
  variant?: "compact" | "detail" | "print";
  className?: string;
}

export function DescriptionChecklist({
  text,
  variant = "compact",
  className = "",
}: DescriptionChecklistProps) {
  const { isChecklist, items } = parseDescriptionChecklist(text);
  if (items.length === 0) return null;

  if (!isChecklist) {
    if (variant === "detail") {
      return (
        <p className={`text-sm text-slate-500 max-w-xl leading-relaxed ${className}`}>
          {items[0]}
        </p>
      );
    }
    if (variant === "print") {
      return (
        <p className={`text-[9px] text-slate-600 leading-relaxed mt-1 ${className}`}>
          {items[0]}
        </p>
      );
    }
    return (
      <p
        className={`text-[11px] sm:text-[11.5px] text-slate-500 leading-relaxed ${className}`}
      >
        {items[0]}
      </p>
    );
  }

  if (variant === "print") {
    return (
      <ul className={`space-y-0.5 mt-1 text-[8.8px] text-slate-600 leading-snug ${className}`}>
        {items.map((item, idx) => (
          <li key={idx} className="flex items-start gap-1">
            <span className="text-emerald-700 font-bold shrink-0 leading-snug">✓</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    );
  }

  if (variant === "detail") {
    return (
      <ul className={`space-y-1.5 max-w-xl text-sm text-slate-600 ${className}`}>
        {items.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
              <Check className="w-2.5 h-2.5 stroke-[3]" />
            </span>
            <span className="leading-snug">{item}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul
      className={`space-y-1 text-[11px] sm:text-[11.5px] text-slate-600 ${className}`}
    >
      {items.map((item, idx) => (
        <li key={idx} className="flex items-start gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          </span>
          <span className="leading-snug">{item}</span>
        </li>
      ))}
    </ul>
  );
}
