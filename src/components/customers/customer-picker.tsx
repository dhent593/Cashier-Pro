"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, User, UserPlus, X } from "lucide-react";
import type { Customer } from "@/types/database";

interface CustomerPickerProps {
  customers: Customer[];
  value: string;
  onChange: (customerId: string) => void;
  onQuickAdd?: () => void;
  placeholder?: string;
}

export function CustomerPicker({
  customers,
  value,
  onChange,
  onQuickAdd,
  placeholder = "Walk-in Customer — cari nama, kode, HP, email...",
}: CustomerPickerProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === value) ?? null,
    [customers, value]
  );

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customers, query]);

  const handleSelect = (id: string) => {
    onChange(id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="flex gap-2 items-start">
      <div ref={boxRef} className="relative flex-1">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={
              open
                ? query
                : selectedCustomer
                ? `${selectedCustomer.name} (${selectedCustomer.code})`
                : ""
            }
            onFocus={() => {
              setQuery("");
              setOpen(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={placeholder}
            className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition"
          />
          {(value || query) && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setQuery("");
                setOpen(true);
              }}
              title="Reset ke Walk-in Customer"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {selectedCustomer && !open && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 px-1">
            <span className="inline-flex items-center gap-1 font-medium text-brand-active">
              <User className="w-3 h-3" /> {selectedCustomer.code}
            </span>
            {selectedCustomer.phone && <span>· {selectedCustomer.phone}</span>}
            {selectedCustomer.email && (
              <span className="truncate">· {selectedCustomer.email}</span>
            )}
          </div>
        )}

        {open && (
          <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white rounded-xl shadow-xl border border-slate-200 max-h-60 overflow-y-auto py-1">
            <button
              type="button"
              onClick={() => handleSelect("")}
              className={`w-full text-left px-3 py-2 text-xs hover:bg-brand-light/50 flex items-center justify-between gap-2 ${
                !value
                  ? "bg-brand-light/40 text-brand-active font-semibold"
                  : "text-slate-700"
              }`}
            >
              <span>Walk-in Customer (Umum)</span>
              {!value && <Check className="w-3.5 h-3.5 text-brand shrink-0" />}
            </button>

            <div className="border-t border-slate-100 my-1" />

            {filteredCustomers.length ? (
              filteredCustomers.map((c) => {
                const active = value === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelect(c.id)}
                    className={`w-full text-left px-3 py-2 hover:bg-brand-light/50 flex items-center justify-between gap-2 transition ${
                      active ? "bg-brand-light/40" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {c.name}{" "}
                        <span className="font-mono font-semibold text-brand text-[10px]">
                          {c.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {[c.phone, c.email].filter(Boolean).join(" · ") || "-"}
                      </div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-brand shrink-0" />}
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-4 text-center text-xs text-slate-400">
                Pelanggan tidak ditemukan.
              </p>
            )}
          </div>
        )}
      </div>

      {onQuickAdd && (
        <button
          type="button"
          onClick={onQuickAdd}
          title="Tambah pelanggan cepat"
          className="px-3 py-2 rounded-xl bg-brand-light text-brand hover:bg-brand hover:text-white transition shrink-0 h-[42px] flex items-center justify-center"
        >
          <UserPlus className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
