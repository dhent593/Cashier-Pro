import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export const branchSchema = z.object({
  code: z.string().trim().min(2, "Kode minimal 2 karakter").max(20),
  name: z.string().trim().min(2, "Nama cabang wajib diisi").max(120),
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  invoice_prefix: z
    .string()
    .trim()
    .min(2, "Prefix minimal 2 karakter")
    .max(10)
    .regex(/^[A-Za-z0-9]+$/, "Prefix hanya huruf dan angka"),
  is_active: z.boolean().default(true),
});

export const productSchema = z.object({
  sku: z.string().trim().min(1, "SKU/kode barang wajib diisi").max(50),
  name: z.string().trim().min(2, "Nama barang wajib diisi").max(150),
  category_id: z.string().uuid().nullable().optional(),
  new_category_name: z.string().trim().max(80).optional(),
  unit: z.string().trim().min(1, "Satuan wajib diisi").max(20).default("pcs"),
  cost_price: z.coerce.number().min(0, "Harga modal tidak boleh negatif"),
  selling_price: z.coerce.number().min(0, "Harga jual tidak boleh negatif"),
  min_stock: z.coerce.number().int().min(0, "Stok minimum tidak boleh negatif").default(5),
  initial_stock: z.coerce.number().int().min(0).optional(),
  branch_id: z.string().uuid().optional(),
  image_url: z.string().url().nullable().optional().or(z.literal("")),
  is_active: z.boolean().default(true),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Nama pelanggan wajib diisi").max(120),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().email("Email tidak valid").optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().default(""),
});

export const vendorSchema = z.object({
  name: z.string().trim().min(2, "Nama vendor wajib diisi").max(120),
  contact_person: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z.string().trim().email("Email tidak valid").optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().default(""),
});

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2, "Nama lengkap wajib diisi").max(120),
  email: z.string().trim().email("Email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter"),
  role: z.enum(["owner", "admin", "kasir", "gudang"]),
  branch_id: z.string().uuid().nullable().optional(),
  position: z.string().trim().max(80).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
});

export const updateUserSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(["owner", "admin", "kasir", "gudang"]).optional(),
  branch_id: z.string().uuid().nullable().optional(),
  position: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  is_active: z.boolean().optional(),
  new_password: z.string().min(6, "Password minimal 6 karakter").optional().or(z.literal("")),
});

export const storeSettingsSchema = z.object({
  store_name: z.string().trim().min(2, "Nama toko wajib diisi").max(120),
  currency: z.enum(["Rp", "₹", "$"]),
  default_tax_rate: z.coerce.number().min(0).max(100),
  default_paper_size: z.enum(["58mm", "80mm"]),
  receipt_footer: z.string().trim().max(300).optional().default(""),
});
