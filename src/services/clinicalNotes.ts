import { api } from "./api";
import type { ClinicalNote, NoteCategory } from "../types/records";

type NewNote = {
  patientId: string;
  category: NoteCategory;
  text: string;
  at?: number;
  appointmentId?: string;
  addendumTo?: string;
  locked?: boolean;
};

type One = { note: ClinicalNote };
type Many = { notes: ClinicalNote[] };

/** Clinical notes live in the hospital database. The server sets the id, author and times, and writes the audit log. */
export const clinicalNotesApi = {
  list: async (filter: { patientId?: string; appointmentId?: string }) => {
    const q = new URLSearchParams({ ...filter, limit: "1000" });
    return (await api.get<Many>(`/clinical-notes?${q}`)).notes;
  },
  notedAppointments: async () => (await api.get<{ appointmentIds: string[] }>("/clinical-notes/appointments")).appointmentIds,
  create: async (data: NewNote) => (await api.post<One>("/clinical-notes", data)).note,
  edit: async (id: string, data: { text: string; category: NoteCategory }) => (await api.put<One>(`/clinical-notes/${id}`, data)).note,
  lock: async (id: string) => (await api.post<One>(`/clinical-notes/${id}/lock`)).note,
  unlock: async (id: string, reason: string) => (await api.post<One>(`/clinical-notes/${id}/unlock`, { reason })).note,
};
