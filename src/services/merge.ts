import { api } from "./api";
import type { Patient } from "../types/patients";

/** Merging runs on the server in one step: everything moves, or nothing does. Administrators only. */
export const mergeApi = {
  /** How many records of each kind a registration has. */
  counts: async (id: string) => (await api.get<{ counts: Record<string, number> }>(`/patients/${encodeURIComponent(id)}/record-counts`)).counts,
  merge: (keepId: string, duplicateId: string) =>
    api.post<{ patient: Patient; moved: Record<string, number>; total: number }>(`/patients/${encodeURIComponent(keepId)}/merge`, { duplicateId }),
};
