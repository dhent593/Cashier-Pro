"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Package, Search, X } from "lucide-react";
import { fmtMoney } from "@/lib/format";
import type { CurrencySymbol, Product } from "@/types/database";

interface ProductPickerProps {
  products: Product[];
  value: string | null;
  currency: CurrencySymbol;
  onChange: (productId: string) => void;
  placeholder?: string;
}

export function ProductPicker({
  products,
  value,
  currency,
  onChange,
  placeholder = "Item Manual / Custom — cari SKU atau nama barang...",
}: ProductPickerProps) {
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

  const selectedProduct = useMemo(
    () => (value ? products.find((p) => p.id === value) ?? null : null),
    [products, value]
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        String(p.selling_price).includes(q)
    );
  }, [products, query]);

  const handleSelect = (id: string) => {
    onChange(id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={
            open
              ? query
              : selectedProduct
              ? `${selectedProduct.sku} — ${selectedProduct.name}`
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
          className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition"
        />
        {(value || query) && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setQuery("");
              setOpen(true);
            }}
            title="Reset ke Item Manual / Custom"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white rounded-xl shadow-xl border border-slate-200 max-h-56 overflow-y-auto py-1">
          <button
            type="button"
            onClick={() => handleSelect("")}
            className={`w-full text-left px-3 py-2 text-xs hover:bg-brand-light/50 flex items-center justify-between gap-2 ${
              !value
                ? "bg-brand-light/40 text-brand-active font-semibold"
                : "text-slate-700"
            }`}
          >
            <span>-- Item Manual / Custom --</span>
            {!value && <Check className="w-3.5 h-3.5 text-brand shrink-0" />}
          </button>

          <div className="border-t border-slate-100 my-1" />

          {filteredProducts.length ? (
            filteredProducts.map((p) => {
              const active = value === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelect(p.id)}
                  className={`w-full text-left px-3 py-2 hover:bg-brand-light/50 flex items-center justify-between gap-2 transition ${
                    active ? "bg-brand-light/40" : ""
                  }`}
                >
                  <div className="min-w-0 flex items-start gap-2">
                    <Package className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        <span className="font-mono font-semibold text-brand text-[10px]">
                          {p.sku}
                        </span>{" "}
                        · {fmtMoney(p.selling_price, currency)} / {p.unit || "pcs"}
                      </div>
                    </div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-brand shrink-0" />}
                </button>
              );
            })
          ) : (
            <p className="px-3 py-4 text-center text-xs text-slate-400">
              Barang tidak ditemukan.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
