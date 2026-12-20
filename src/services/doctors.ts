import { api } from "./api";

export interface DoctorProfile {
  id: string;
  name: string;
  specialty?: string;
  status?: string;
  days?: number[];
  start?: string;
  end?: string;
  email?: string;
  phone?: string;
}

export interface DoctorInput {
  name: string;
  specialty?: string;
  phone?: string;
  email?: string;
  days: number[];
  start: string;
  end: string;
  status?: string;
}

export const doctorsApi = {
  list: async (): Promise<DoctorProfile[]> => {
    const res = await api.get<{ doctors: DoctorProfile[] }>("/doctor");
    return res.doctors ?? [];
  },
  create: (data: DoctorInput) => api.post<{ doctor: DoctorProfile }>("/doctor", data),
  update: (id: string, data: Partial<DoctorInput>) =>
    api.put<{ doctor: DoctorProfile }>(`/doctor/${id}`, data),
  setStatus: (id: string, status: string) =>
    api.post<{ doctor: DoctorProfile }>(`/doctor/${id}/status`, { status }),
  remove: (id: string) => api.del<{ ok: boolean }>(`/doctor/${id}`),
};

export async function doctorNames(): Promise<string[]> {
  const list = await doctorsApi.list();
  return list.map((d) => d.name).filter(Boolean);
}
