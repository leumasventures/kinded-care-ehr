import { api } from "./api";
import type { Administration } from "../types/records";

export interface VitalAlert {
  field: string;
  level: "warning" | "critical";
  message: string;
}

export interface Vitals {
  id: string;
  patientId: string;
  patient?: string;
  admissionId?: string | null;
  tempC?: number | null;
  pulse?: number | null;
  respRate?: number | null;
  bpSys?: number | null;
  bpDia?: number | null;
  spo2?: number | null;
  weightKg?: number | null;
  notes?: string | null;
  recordedBy?: string | null;
  recordedAt: string;
  /** When it was recorded, in milliseconds. */
  recordedMs?: number | null;
  alerts?: VitalAlert[];
}

export interface NursingNote {
  id: string;
  patientId: string;
  patient?: string;
  admissionId?: string | null;
  note: string;
  author?: string | null;
  createdAt: string;
  createdMs?: number | null;
}

/** One admitted patient with their latest vitals. */
export interface WardBoardRow {
  admissionId: string;
  patientId: string;
  patient: string;
  ward: string | null;
  bed: string | null;
  latest?: Vitals | null;
}

export type DoseStatus = "Due" | "Given" | "Held" | "Refused";

/** One scheduled dose on today's medication round. */
export interface Dose {
  id: string;
  rxId: string;
  patientId: string;
  admissionId: string;
  patient: string;
  ward: string | null;
  bed: string | null;
  drug: string;
  dose: string;
  route: string;
  /** "08:00", or "STAT" for a once-only dose. */
  time: string;
  /** When the prescription was written, in milliseconds. */
  createdAt: number;
  status: DoseStatus;
  doneAt?: number;
  doneBy?: string;
}

export interface NursingTask {
  id: string;
  text: string;
  patientId: string | null;
  patient: string | null;
  admissionId: string | null;
  done: boolean;
  doneBy: string | null;
  doneAt: number | null;
  createdBy: string;
  createdAt: number;
}

export interface VitalsInput {
  patientId: string;
  tempC?: number;
  pulse?: number;
  respRate?: number;
  bpSys?: number;
  bpDia?: number;
  spo2?: number;
  weightKg?: number;
  notes?: string;
}

export interface NoteInput {
  patientId: string;
  note: string;
}

export interface GiveInput {
  prescriptionId: string;
  outcome: "Given" | "Held" | "Refused";
  /** The scheduled time ("08:00" or "STAT") for a round dose; leave out for an as-needed dose. */
  slot?: string;
  /** The day of the round, YYYY-MM-DD. */
  date?: string;
  /** When it was actually given, in milliseconds. Defaults to now. */
  at?: number;
  note?: string;
}

export const nursingApi = {
  vitals: async (patientId: string, limit?: number) => {
    const q = new URLSearchParams({ patientId });
    if (limit !== undefined) q.set("limit", String(limit));
    return (await api.get<{ vitals: Vitals[] }>(`/nursing/vitals?${q}`)).vitals;
  },
  recordVitals: (data: VitalsInput) => api.post<{ vitals: Vitals }>("/nursing/vitals", data),
  board: async (ward?: string) => {
    const q = ward ? `?ward=${encodeURIComponent(ward)}` : "";
    return (await api.get<{ board: WardBoardRow[] }>(`/nursing/board${q}`)).board;
  },
  /** One patient's nursing notes, or with no patient the notes of everyone admitted now. */
  notes: async (patientId?: string) =>
    (await api.get<{ notes: NursingNote[] }>(`/nursing/notes${patientId ? `?patientId=${encodeURIComponent(patientId)}` : ""}`)).notes,
  createNote: (data: NoteInput) => api.post<{ note: NursingNote }>("/nursing/notes", data),

  /** Today's doses for everyone admitted. `date` is the nurse's calendar day, YYYY-MM-DD. */
  medRound: async (date: string, ward?: string) => {
    const q = new URLSearchParams({ date });
    if (ward) q.set("ward", ward);
    return (await api.get<{ doses: Dose[] }>(`/nursing/medround?${q}`)).doses;
  },
  /** Every dose given, held or refused for one patient, newest first. */
  administrations: async (patientId: string) =>
    (await api.get<{ administrations: Administration[] }>(`/nursing/administrations?patientId=${encodeURIComponent(patientId)}`)).administrations,
  giveDose: (data: GiveInput) => api.post<{ administration: Administration }>("/nursing/administrations", data),

  tasks: async () => (await api.get<{ tasks: NursingTask[] }>("/nursing/tasks")).tasks,
  addTask: (data: { text: string; patientId?: string }) => api.post<{ task: NursingTask }>("/nursing/tasks", data),
  setTaskDone: (id: string, done: boolean) => api.post<{ task: NursingTask }>(`/nursing/tasks/${id}/done`, { done }),
  deleteTask: (id: string) => api.del<{ ok: boolean }>(`/nursing/tasks/${id}`),
};
