import { api } from "./api";

export interface HospitalProfile {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export interface AppSettings {
  hospital: HospitalProfile;
  notify: {
    appointments: boolean;
    lowStock: boolean;
    labResults: boolean;
    overdueInvoices: boolean;
  };
  lowStockThreshold: number;
  invoiceDueDays: number;
  vatPercent: number;
  invoiceFooter: string;
  sessionTimeoutMins: number;
  minPasswordLength: number;
}

export const settingsApi = {
  get: async () => (await api.get<{ settings: AppSettings }>("/settings")).settings,
  update: (patch: Partial<AppSettings>) =>
    api.put<{ settings: AppSettings }>("/settings", patch),
};
