import { api } from "./api";

export interface AccountBook {
  id: string;
  name: string;
  kind?: string;
  opening?: number;
  active?: boolean;
}

export interface LedgerTxn {
  id: string;
  bookId: string;
  bookName?: string;
  date: string;
  type: string;
  category?: string;
  amount: number;
  memo?: string;
  reference?: string;
  voided?: boolean;
}

export interface BookInput {
  name: string;
  kind?: string;
  opening?: number;
}

export interface TxnInput {
  bookId: string;
  date: string;
  type: "Income" | "Expense" | "Transfer" | "Payroll";
  category?: string;
  amount: number;
  memo?: string;
  reference?: string;
}

export const ledgerApi = {
  books: async () => (await api.get<{ books: AccountBook[] }>("/accounts/books")).books ?? [],
  addBook: (data: BookInput) => api.post<{ book: AccountBook }>("/accounts/books", data),
  transactions: async (f: { from?: string; to?: string; type?: string; bookId?: string; limit?: number } = {}) => {
    const p = new URLSearchParams();
    if (f.from) p.set("from", f.from);
    if (f.to) p.set("to", f.to);
    if (f.type) p.set("type", f.type);
    if (f.bookId) p.set("bookId", f.bookId);
    if (f.limit) p.set("limit", String(f.limit));
    const q = p.toString() ? `?${p}` : "";
    return (await api.get<{ transactions: LedgerTxn[] }>(`/accounts/transactions${q}`)).transactions ?? [];
  },
  addTxn: (data: TxnInput) => api.post<{ transaction: LedgerTxn }>("/accounts/transactions", data),
  voidTxn: (id: string) => api.post<{ transaction: LedgerTxn }>(`/accounts/transactions/${id}/void`, {}),
  balances: async () => (await api.get<{ balances: unknown }>("/accounts/balances")).balances,
};
