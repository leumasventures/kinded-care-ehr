// Laboratory orders, exactly as the server sends them.
export const LAB_STATUSES = ["Ordered", "Collected", "Resulted", "Cancelled"] as const;
export type LabStatus = (typeof LAB_STATUSES)[number];
export const STATUS_LABEL: Record<LabStatus, string> = { Ordered: "Awaiting sample", Collected: "Sample collected", Resulted: "Results ready", Cancelled: "Cancelled" };

export type Priority = "Routine" | "Urgent" | "Stat";

export const FLAGS = ["Normal", "Low", "High", "Critical"] as const;
export type Flag = (typeof FLAGS)[number];

export interface LabTest {
  id: number; // the line on the order
  code?: string;
  name: string;
  result?: string | null; // results are only sent when one order is opened
  unit?: string | null;
  referenceRange?: string | null;
  flag?: Flag | null;
}

export interface LabOrder {
  id: string;
  patientId: string;
  patient: string;
  priority: Priority;
  status: LabStatus;
  orderedBy?: string | null; // who entered the order
  requestedBy?: string | null; // the doctor who asked for it
  appointmentId?: string | null; // set when ordered from a consultation
  orderedAt: string;
  resultedAt?: string | null;
  reviewedAt?: string | null;
  critical: boolean;
  charged: number; // what was put on the bill
  clinicalNotes?: string | null;
  tests: LabTest[];
}
