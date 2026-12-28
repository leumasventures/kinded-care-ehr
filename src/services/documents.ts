import { api } from "./api";
import type { DocData, DocType, IssuedDoc } from "../types/documents";

/** What the form sends. The server adds the number, author, allergies, drug details and admission dates. */
export type DocumentInput = { type: DocType; patientId: string; rxIds?: string[] } & Pick<
  DocData,
  "from" | "to" | "showDiagnosis" | "diagnosis" | "remarks" | "recipient" | "facility" | "specialty" | "urgency" | "reason" | "summary" | "investigations" | "admissionId" | "course" | "followUp" | "followUpDate"
>;

export const documentsApi = {
  list: async (patientId: string) => (await api.get<{ documents: IssuedDoc[] }>(`/documents?patientId=${encodeURIComponent(patientId)}`)).documents,
  issue: async (data: DocumentInput) => (await api.post<{ document: IssuedDoc }>("/documents", data)).document,
  /** Records in the audit log that an issued document was opened again. */
  viewed: (id: string) => api.post<{ ok: boolean }>(`/documents/${id}/viewed`, {}),
};
