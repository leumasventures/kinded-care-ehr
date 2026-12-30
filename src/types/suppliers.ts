
export interface Supplier {
  id: string;
  name: string;
  contact?: string; // person to call
  phone?: string;
  email?: string;
  address?: string;
  deliveries?: number; // how many deliveries are on record
}

/** One delivery of one drug. Receipts are a record: they are never edited or deleted. */
export interface StockReceipt {
  id: string;
  date: string; // YYYY-MM-DD
  sku: string;
  drug: string;
  qty: number;
  batch?: string;
  expiry: string; // YYYY-MM-DD
  supplierId?: string;
  supplier?: string; // name as it was at the time
  unitCost?: number; // ₦ per unit
  reference?: string; // supplier's invoice or delivery note number
  receivedBy: string;
  createdAt: number;
}

export const receiptValue = (r: StockReceipt) => Math.round((r.unitCost ?? 0) * r.qty * 100) / 100;
