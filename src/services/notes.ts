import { api } from "./api";
import type { ClinicalNote, NoteCategory } from "../types/records";

export interface NoteInput {
  patientId: string;
  category?: NoteCategory;
  text: string;
  /** When it happened, in milliseconds. Defaults to now. */
  at?: number;
  appointmentId?: string;
  /** Set to add an addendum to an existing note. */
  addendumTo?: string;
  locked?: boolean;
  authorRole?: string;
}

function qs(params: Record<string, string | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const notesApi = {
  /** Notes and addenda for a patient, or for one appointment. */
  list: async (f: { patientId?: string; appointmentId?: string }) =>
    (await api.get<{ notes: ClinicalNote[] }>(`/clinical-notes${qs(f)}`)).notes ?? [],
  /** Ids of appointments that already have a note written from them. */
  noted: async () => (await api.get<{ appointmentIds: string[] }>("/clinical-notes/appointments")).appointmentIds ?? [],
  create: (data: NoteInput) => api.post<{ note: ClinicalNote }>("/clinical-notes", data),
  edit: (id: string, data: { text: string; category: NoteCategory }) => api.put<{ note: ClinicalNote }>(`/clinical-notes/${id}`, data),
  lock: (id: string) => api.post<{ note: ClinicalNote }>(`/clinical-notes/${id}/lock`, {}),
  unlock: (id: string, reason: string) => api.post<{ note: ClinicalNote }>(`/clinical-notes/${id}/unlock`, { reason }),
};
