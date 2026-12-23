import { api } from "./api";
import type { Claim } from "../types/claims";
import type { Invoice } from "../types/billing";

/** Unpaid invoices of one payer's patients that are not in a live claim. */
export interface ClaimableGroup {
  payer: string;
  payerType: string;
  rows: { invoice: Invoice; memberId?: string; balance: number }[];
}

type One = { claim: Claim };

/** Claims live in the hospital database. The server checks every step, posts payments to the invoices and writes the audit log. */
export const claimsApi = {
  list: async () => (await api.get<{ claims: Claim[] }>("/claims")).claims,
  claimable: async () => (await api.get<{ groups: ClaimableGroup[] }>("/claims/claimable")).groups,
  create: async (data: { payer: string; payerType: string; invoiceIds: string[] }) => (await api.post<One>("/claims", data)).claim,
  submit: (id: string, data: { submittedOn: string; reference?: string }) => api.post<One>(`/claims/${id}/submit`, data),
  approve: (id: string, approvedAmount: number) => api.post<One>(`/claims/${id}/approve`, { approvedAmount }),
  reject: (id: string, reason: string) => api.post<One>(`/claims/${id}/reject`, { reason }),
  pay: (id: string, data: { amount: number; date: string; reference?: string }) => api.post<One>(`/claims/${id}/payments`, data),
  remove: (id: string) => api.del(`/claims/${id}`),
};
