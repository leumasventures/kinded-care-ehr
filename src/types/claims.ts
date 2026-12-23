export const CLAIM_STATUSES = ["Draft", "Submitted", "Approved", "Rejected", "Paid"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export interface ClaimLine {
  invoiceId: string;
  number: string; // invoice number
  patientId: string;
  patient: string;
  memberId?: string;
  amount: number; // invoice balance when the claim was made
}

export interface ClaimEvent {
  at: number;
  by: string;
  text: string;
}

/** A batch of invoices sent to one insurer, HMO or company for payment. */
export interface Claim {
  id: string;
  number: string; // CLM-1001
  payer: string; // insurer / HMO / company name
  payerType: string; // NHIA / NHIS, HMO, Corporate
  createdAt: number;
  createdBy: string;
  status: ClaimStatus;
  lines: ClaimLine[];
  submittedOn?: string; // YYYY-MM-DD
  reference?: string; // the payer's own claim reference
  approvedAmount?: number;
  receivedAmount: number;
  rejectionReason?: string;
  history: ClaimEvent[];
}

export const claimTotal = (c: Claim) => Math.round(c.lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;

/** What the payer still owes on this claim. */
export function claimOutstanding(c: Claim) {
  if (c.status === "Rejected" || c.status === "Paid") return 0;
  const target = c.status === "Approved" ? c.approvedAmount ?? 0 : claimTotal(c);
  return Math.max(0, Math.round((target - c.receivedAmount) * 100) / 100);
}
