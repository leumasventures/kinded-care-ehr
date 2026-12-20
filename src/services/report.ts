import { api } from "./api";

function rangeQs(from: string, to: string) {
  return `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
}

export const reportsApi = {
  revenue: async (from: string, to: string) =>
    (await api.get<{ report: unknown }>(`/reports/revenue${rangeQs(from, to)}`)).report,
  claims: async (from: string, to: string) =>
    (await api.get<{ report: unknown }>(`/reports/claims${rangeQs(from, to)}`)).report,
  admissions: async (from: string, to: string) =>
    (await api.get<{ report: unknown }>(`/reports/admissions${rangeQs(from, to)}`)).report,
  appointments: async (from: string, to: string) =>
    (await api.get<{ report: unknown }>(`/reports/appointments${rangeQs(from, to)}`)).report,
  laboratory: async (from: string, to: string) =>
    (await api.get<{ report: unknown }>(`/reports/laboratory${rangeQs(from, to)}`)).report,
  pharmacy: async (from: string, to: string) =>
    (await api.get<{ report: unknown }>(`/reports/pharmacy${rangeQs(from, to)}`)).report,
  receivables: async () => (await api.get<{ report: unknown }>("/reports/receivables")).report,
};
