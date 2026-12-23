import { api } from "./api";
import type { Triage } from "../types/triage";

export type NewTriage = Omit<Triage, "id" | "patientId" | "at" | "by" | "role">;

/** Triage readings live in the hospital database. The server sets the patient, author and time, and writes the audit log. */
export const triageApi = {
  /** Readings for one appointment, newest first. */
  list: async (appointmentId: string) => (await api.get<{ readings: Triage[] }>(`/triage?${new URLSearchParams({ appointmentId })}`)).readings,
  triagedAppointments: async () => (await api.get<{ appointmentIds: string[] }>("/triage/appointments")).appointmentIds,
  create: async (data: NewTriage) => (await api.post<{ reading: Triage }>("/triage", data)).reading,
};
