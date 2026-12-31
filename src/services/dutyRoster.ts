import { api } from "./api";

export interface RosterEntry {
  id: string;
  staffId: string;
  staff: string;
  roleId?: string;
  role?: string;
  date: string;
  shift: string;
  department?: string | null;
  notes?: string | null;
}

export interface RosterInput {
  staffId: string;
  date: string;
  shift: string;
  department?: string;
  notes?: string;
}

export interface RosterFilters {
  from?: string;
  to?: string;
  staffId?: string;
  department?: string;
  limit?: number;
}

function qs(f: RosterFilters) {
  const p = new URLSearchParams();
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.staffId) p.set("staffId", f.staffId);
  if (f.department) p.set("department", f.department);
  if (f.limit !== undefined) p.set("limit", String(f.limit));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const dutyRosterApi = {
  /** The whole roster. Needs Roster view. */
  list: (f: RosterFilters = {}) => api.get<{ entries: RosterEntry[] }>(`/duty-roster${qs(f)}`).then((r) => r.entries),
  /** Your own shifts. Open to everyone. */
  mine: (f: Pick<RosterFilters, "from" | "to"> = {}) => api.get<{ entries: RosterEntry[] }>(`/duty-roster/mine${qs(f)}`).then((r) => r.entries),
  /** Who is rostered on one date. Open to everyone. */
  onDuty: (date: string) => api.get<{ shifts: { shift: string; staff: RosterEntry[] }[] }>(`/duty-roster/on-duty?date=${date}`).then((r) => r.shifts.flatMap((s) => s.staff)),
  /** Saves all the shifts or none of them. */
  assign: (entries: RosterInput[]) => api.post<{ created: number; skipped: number }>("/duty-roster/assign", { entries }),
  update: (id: string, data: Partial<RosterInput>) => api.put<{ entry: RosterEntry }>(`/duty-roster/${id}`, data),
  remove: (id: string) => api.del<{ ok: boolean }>(`/duty-roster/${id}`),
};
