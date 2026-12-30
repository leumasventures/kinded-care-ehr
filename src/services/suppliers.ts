import { api } from "./api";
import type { StockReceipt, Supplier } from "../types/suppliers";

export type SupplierInput = Omit<Supplier, "id" | "deliveries">;

export interface ReceiptInput {
  /** Chosen once per delivery form, so sending it again can't add the stock twice. */
  id: string;
  drugId: string;
  qty: number;
  expiry: string;
  batch?: string;
  supplierId?: string;
  newSupplier?: string;
  unitCost?: number;
  reference?: string;
}

/** Suppliers and deliveries live in the hospital database. The server adds the stock and keeps the delivery record in one step. */
export const suppliersApi = {
  list: async () => (await api.get<{ suppliers: Supplier[] }>("/pharmacy/suppliers")).suppliers,
  create: (data: SupplierInput) => api.post<{ supplier: Supplier }>("/pharmacy/suppliers", data),
  update: (id: string, data: SupplierInput) => api.put<{ supplier: Supplier }>(`/pharmacy/suppliers/${id}`, data),
  remove: (id: string) => api.del(`/pharmacy/suppliers/${id}`),
  receipts: async () => (await api.get<{ receipts: StockReceipt[] }>("/pharmacy/receipts")).receipts,
  receive: (data: ReceiptInput) => api.post<{ receipt: StockReceipt; repeated: boolean }>("/pharmacy/receipts", data),
};
