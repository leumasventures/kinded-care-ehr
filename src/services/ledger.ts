import { api } from "./api";
import type { Employee, MoneyAccount, PayrollRun, Txn } from "../types/accounts";

export type NewAccount = Omit<MoneyAccount, "id">;
export type NewEmployee = Omit<Employee, "id">;
export type NewTxn = {
  date: string;
  type: Txn["type"];
  category?: string;
  description: string;
  party: string;
  reference: string;
  amount: number;
  accountId: string;
  toAccountId?: string;
};
type Payment = { accountId: string; date: string };
export type WaitingPayment = { paymentId: number; invoice: string; patient: string; date: string; amount: number; method: string; reference: string; problem: string | null };
export type BillingPosting = { map: Record<string, string>; waiting: WaitingPayment[] };

/** Money accounts, the ledger and payroll live in the hospital database. The server checks each step and writes the audit log. */
export const ledgerApi = {
  accounts: async () => (await api.get<{ accounts: (MoneyAccount & { balance: number })[] }>("/accounts/money-accounts")).accounts,
  addAccount: (data: NewAccount) => api.post("/accounts/money-accounts", data),
  updateAccount: (id: string, data: Partial<Pick<MoneyAccount, "name" | "bankName" | "accountNumber" | "active">>) => api.put(`/accounts/money-accounts/${id}`, data),
  transactions: async () => (await api.get<{ txns: Txn[] }>("/accounts/transactions?limit=2000")).txns,
  addTxn: (data: NewTxn) => api.post("/accounts/transactions", data),
  voidTxn: (id: string, reason: string) => api.post(`/accounts/transactions/${id}/void`, { reason }),
  billingPosting: () => api.get<BillingPosting>("/accounts/billing-posting"),
  chooseBillingAccounts: (map: Record<string, string>) => api.put("/accounts/billing-posting", { map }),
  postPayments: (paymentIds: number[]) => api.post("/accounts/billing-posting/post", { paymentIds }),
  markPayments: (paymentIds: number[]) => api.post("/accounts/billing-posting/mark", { paymentIds }),
  employees: async () => (await api.get<{ employees: Employee[] }>("/accounts/employees")).employees,
  addEmployee: (data: NewEmployee) => api.post("/accounts/employees", data),
  updateEmployee: (id: string, data: Partial<NewEmployee>) => api.put(`/accounts/employees/${id}`, data),
  runs: async () => (await api.get<{ runs: PayrollRun[] }>("/accounts/payroll")).runs,
  prepareRun: (month: string) => api.post("/accounts/payroll", { month }),
  updateRunLine: (runId: string, employeeId: string, data: { bonus?: number; paye?: number; other?: number }) => api.put(`/accounts/payroll/${runId}/lines/${employeeId}`, data),
  discardRun: (runId: string) => api.del(`/accounts/payroll/${runId}`),
  payRun: (runId: string, data: Payment) => api.post(`/accounts/payroll/${runId}/pay`, data),
  remitRun: (runId: string, data: Payment) => api.post(`/accounts/payroll/${runId}/remit`, data),
};
