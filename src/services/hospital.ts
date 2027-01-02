// The hospital's details and billing defaults, as saved on the Settings page. Read from the database when the app opens,
// on every page change and when the tab is returned to, so a change made by someone else shows up too.
import { useSyncExternalStore } from "react";
import { api } from "./api";
import { HOSPITAL, HOSPITAL_DEFAULTS } from "../types/billing";
import type { AppSettings, HospitalProfile } from "./settings";

let billing = { invoiceDueDays: 14, vatPercent: 0, invoiceFooter: "" };
let timeoutMins = 30;
let snapshot: HospitalProfile = { ...HOSPITAL };
const listeners = new Set<() => void>();

export const billingDefaults = () => billing;
export const sessionTimeoutMins = () => timeoutMins;
/** Set when someone is signed out for being idle, so the sign-in screen can say why. */
export const IDLE_NOTICE_KEY = "hms_idle";

export function applySettings(s: { hospital: HospitalProfile } & Partial<AppSettings>) {
  for (const k of ["name", "address", "phone", "email"] as const) HOSPITAL[k] = s.hospital[k]?.trim() || HOSPITAL_DEFAULTS[k];
  billing = {
    invoiceDueDays: s.invoiceDueDays ?? billing.invoiceDueDays,
    vatPercent: s.vatPercent ?? billing.vatPercent,
    invoiceFooter: s.invoiceFooter ?? billing.invoiceFooter,
  };
  timeoutMins = s.sessionTimeoutMins || timeoutMins;
  document.title = HOSPITAL.name;
  if (JSON.stringify(snapshot) !== JSON.stringify(HOSPITAL)) {
    snapshot = { ...HOSPITAL };
    listeners.forEach((f) => f());
  }
}

/** Signed out, only the hospital's name and contact details can be read. A failed read keeps what is already shown. */
export async function refreshSettings(signedIn: boolean) {
  try {
    if (signedIn) applySettings((await api.get<{ settings: AppSettings }>("/settings/current")).settings);
    else applySettings(await api.get<{ hospital: HospitalProfile }>("/settings/public"));
  } catch {
    /* offline or not allowed yet: try again at the next page change */
  }
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export const useHospital = () => useSyncExternalStore(subscribe, () => snapshot);
