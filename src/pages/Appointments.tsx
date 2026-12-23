import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, ChevronLeft, ChevronRight, FileText, FolderOpen, HeartPulse, Pencil, Plus, Search, UserX, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ConsultationNote from "../components/patients/ConsultationNote";
import TriageForm from "../components/patients/TriageForm";
import { loadLabOrders } from "../types/laboratory";
import { triageApi } from "../services/triage";
import { clinicalNotesApi } from "../services/clinicalNotes";
import PatientPicker from "../components/patients/PatientPicker";
import type { Patient } from "../types/patients";
import { readPatientCache } from "../services/patients";
import Modal from "../components/billing/Modal";
import { addDaysISO, formatNaira, todayISO } from "../types/billing";
import { loadPriceList } from "../types/pricing";
import {
  SLOTS,
  STATUSES,
  VISIT_TYPES,
  fmtTime,
  isActive,
  isBooked,
  nowHHmm,
  type Appointment,
  type AppointmentStatus,
  type VisitType,
} from "../types/appointments";
import { appointmentsApi } from "../services/appointment";
import { ApiError } from "../services/api";
import { useDoctors } from "../hooks/useDoctors";

const statusStyle: Record<AppointmentStatus, string> = {
  Scheduled: "bg-blue-50 text-blue-700",
  "Checked in": "bg-violet-50 text-violet-700",
  "In Progress": "bg-amber-50 text-amber-700",
  Completed: "bg-emerald-50 text-emerald-700",
  Cancelled: "bg-rose-50 text-rose-700",
  "No-show": "bg-slate-100 text-slate-600",
};

// The one-click "next step" for each status.
const nextStep: Partial<Record<AppointmentStatus, { label: string; to: AppointmentStatus }>> = {
  Scheduled: { label: "Check in", to: "Checked in" },
  "Checked in": { label: "Start", to: "In Progress" },
  "In Progress": { label: "Complete", to: "Completed" },
};

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function AppointmentForm({
  appointment,
  appointments,
  presetDate,
  fees,
  onSave,
  onClose,
}: {
  appointment: Appointment | null; // null = new booking
  appointments: Appointment[];
  presetDate: string;
  fees: Record<VisitType, number | undefined>;
  onSave: (a: Appointment) => void;
  onClose: () => void;
}) {
  const today = todayISO();
  const [patient, setPatient] = useState<Patient | null>(() => readPatientCache().find((p) => p.id === appointment?.patientId) ?? null);
  const [phone, setPhone] = useState(appointment?.phone ?? "");
  const { names } = useDoctors();
  const [doctor, setDoctor] = useState(appointment?.doctor ?? "");
  const [date, setDate] = useState(appointment?.date ?? (presetDate < today ? today : presetDate));
  const [chosenTime, setChosenTime] = useState(appointment?.time ?? "");
  const [type, setType] = useState<VisitType>(appointment?.type ?? VISIT_TYPES[0].name);
  const [reason, setReason] = useState(appointment?.reason ?? "");
  const [error, setError] = useState("");

  const slotOk = (t: string) =>
    !isBooked(appointments, doctor, date, t, appointment?.id) &&
    !(date === today && t < nowHHmm() && t !== appointment?.time);

  const freeSlots = SLOTS.filter(slotOk);
  const time = slotOk(chosenTime) && chosenTime ? chosenTime : freeSlots[0] ?? "";
  const fee = fees[type];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!patient) return setError("Choose a registered patient. New patients must be registered first.");
    if (!doctor || doctor.trim().length < 2) return setError("Choose a doctor from the list. Add doctors under the Doctors page first.");
    if (date < today) return setError("Choose today or a future date.");
    if (!time) return setError("No free slots for this doctor on that day. Pick another date or doctor.");
    if (isBooked(appointments, doctor, date, time, appointment?.id)) return setError("That slot has just been taken.");

    onSave({
      id: appointment?.id ?? "",
      patientId: patient.id,
      patient: patient.name,
      phone: phone.trim() || undefined,
      doctor,
      date,
      time,
      type,
      reason: reason.trim() || undefined,
      status: appointment?.status ?? "Scheduled",
    });
  };

  return (
    <Modal title={appointment ? `Reschedule ${appointment.id}` : "Book Appointment"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <PatientPicker value={patient} onChange={(p) => { setPatient(p); if (p && !phone) setPhone(p.phone); }} autoFocus={!appointment} />
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Phone (optional)</span>
            <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Doctor</span>
            <select className={inputClass} value={doctor} onChange={(e) => setDoctor(e.target.value)}>
              {names.length === 0 ? <option value="">No doctors registered</option> : names.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Date</span>
            <input type="date" className={inputClass} value={date} min={today} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Time</span>
            {freeSlots.length === 0 ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Fully booked.</p>
            ) : (
              <select className={inputClass} value={time} onChange={(e) => setChosenTime(e.target.value)}>
                {SLOTS.map((t) => (
                  <option key={t} value={t} disabled={!slotOk(t)}>
                    {fmtTime(t)}
                    {slotOk(t) ? "" : " (unavailable)"}
                  </option>
                ))}
              </select>
            )}
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Visit type</span>
            <select className={inputClass} value={type} onChange={(e) => setType(e.target.value as VisitType)}>
              {VISIT_TYPES.map((v) => (
                <option key={v.name}>{v.name}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block text-slate-600">Reason for visit (optional)</span>
          <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {fee !== undefined && (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            Consultation fee: <span className="font-medium text-slate-800">{formatNaira(fee)}</span> (from the Price List)
          </p>
        )}
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!time}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {appointment ? "Save" : "Book"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Appointments() {
  const { names } = useDoctors();
  const { can } = useAuth();
  const canNote = can("Patients", "create"); // doctors write consultation notes into the patient chart
  const canTriage = can("Nursing", "create") || can("Appointments", "edit");
  const [triageFor, setTriageFor] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteTick, setNoteTick] = useState(0);
  const [noted, setNoted] = useState<Set<string>>(new Set());
  const [triaged, setTriaged] = useState<Set<string>>(new Set());
  useEffect(() => {
    triageApi.triagedAppointments().then((ids) => setTriaged(new Set(ids))).catch(() => setTriaged(new Set()));
  }, [noteTick]);
  useEffect(() => {
    clinicalNotesApi.notedAppointments().then((ids) => setNoted(new Set(ids))).catch(() => setNoted(new Set()));
  }, [noteTick]);
  const [flash, setFlash] = useState("");
  const today = todayISO();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [scope, setScope] = useState<"day" | "upcoming" | "all">("day");
  const [date, setDate] = useState(today);
  const [doctorFilter, setDoctorFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AppointmentStatus>("all");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<"book" | string | null>(null); // "book" or an appointment id

  const reload = async () => {
    setLoadError("");
    try {
      const filters =
        scope === "day"
          ? { date, limit: 500 }
          : scope === "upcoming"
            ? { from: today, limit: 500 }
            : { newestFirst: true as const, limit: 500 };
      const list = await appointmentsApi.list(filters);
      setAppointments(list);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "Could not load appointments.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, date]);

  // Consultation fees come from the Price List.
  const fees = useMemo(() => {
    const byName = new Map(loadPriceList().map((p) => [p.name.toLowerCase(), p.price]));
    return Object.fromEntries(VISIT_TYPES.map((v) => [v.name, byName.get(v.priceName.toLowerCase())])) as Record<VisitType, number | undefined>;
  }, []);

  const scoped = appointments
    .filter((a) => (scope === "day" ? a.date === date : scope === "upcoming" ? a.date >= today && isActive(a.status) : true))
    .filter((a) => doctorFilter === "all" || a.doctor === doctorFilter);

  const rows = scoped
    .filter((a) => statusFilter === "all" || a.status === statusFilter)
    .filter((a) => {
      const q = query.trim().toLowerCase();
      return !q || a.patient.toLowerCase().includes(q) || a.id.toLowerCase().includes(q) || (a.phone ?? "").includes(q);
    })
    .sort((a, b) => {
      const cmp = `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
      return scope === "all" ? -cmp : cmp;
    });

  const count = (...s: AppointmentStatus[]) => scoped.filter((a) => s.includes(a.status)).length;
  const cards = [
    { label: "Total", value: scoped.length, tone: "text-slate-800" },
    { label: "Waiting", value: count("Scheduled", "Checked in"), tone: "text-blue-600" },
    { label: "In progress", value: count("In Progress"), tone: "text-amber-600" },
    { label: "Completed", value: count("Completed"), tone: "text-emerald-600" },
    { label: "Cancelled / no-show", value: count("Cancelled", "No-show"), tone: "text-rose-600" },
  ];

  const editing = modal && modal !== "book" ? appointments.find((a) => a.id === modal) : undefined;

  const say = (m: string) => {
    setFlash(m);
    window.setTimeout(() => setFlash(""), 4500);
  };

  const setStatus = async (id: string, status: AppointmentStatus) => {
    try {
      const { appointment } = await appointmentsApi.setStatus(id, status);
      setAppointments((prev) => prev.map((a) => (a.id === id ? appointment : a)));
      say(`Marked ${status}.`);
    } catch (e) {
      say(e instanceof ApiError ? e.message : "Could not update status.");
    }
  };

  const cancel = (a: Appointment) => {
    if (window.confirm(`Cancel ${a.patient}'s appointment on ${a.date} at ${fmtTime(a.time)}?`)) setStatus(a.id, "Cancelled");
  };

  const save = async (a: Appointment) => {
    try {
      if (appointments.some((x) => x.id === a.id)) {
        const { appointment } = await appointmentsApi.update(a.id, {
          doctor: a.doctor,
          date: a.date,
          time: a.time,
          type: a.type,
          reason: a.reason,
        });
        setAppointments((prev) => prev.map((x) => (x.id === a.id ? appointment : x)));
      } else {
        const { appointment } = await appointmentsApi.create({
          patientId: a.patientId,
          doctor: a.doctor,
          date: a.date,
          time: a.time,
          type: a.type,
          reason: a.reason,
        });
        setAppointments((prev) => [...prev, appointment]);
      }
      setModal(null);
      if (scope === "day") setDate(a.date);
      say("Appointment saved.");
    } catch (e) {
      say(e instanceof ApiError ? e.message : "Could not save appointment.");
    }
  };

  const nowTime = nowHHmm();
  // Visits that already have a consultation note (re-read after each save).
  // Lab orders raised from each visit, so the doctor can see when results are back.
  const labsByVisit = useMemo(() => {
    const m = new Map<string, { open: number; ready: number }>();
    for (const o of loadLabOrders()) {
      if (!o.appointmentId || o.status === "Cancelled") continue;
      const x = m.get(o.appointmentId) ?? { open: 0, ready: 0 };
      if (o.status === "Ready") x.ready++;
      else x.open++;
      m.set(o.appointmentId, x);
    }
    return m;
  }, [noteTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const triageTarget = triageFor ? appointments.find((a) => a.id === triageFor) : undefined;
  const noteTarget = noteFor ? appointments.find((a) => a.id === noteFor) : undefined;

  if (loading) return <div className="p-8 text-sm text-slate-500">Loading appointments…</div>;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{c.label}</p>
            <p className={`mt-1 text-2xl font-semibold ${c.tone}`}>{c.value}</p>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ["day", "Day"],
                  ["upcoming", "Upcoming"],
                  ["all", "All"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setScope(id)}
                  className={`rounded-md px-4 py-1.5 text-sm font-medium ${
                    scope === id ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {scope === "day" && (
              <div className="flex items-center gap-1">
                <button onClick={() => setDate(addDaysISO(date, -1))} aria-label="Previous day" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
                  <ChevronLeft size={18} />
                </button>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                  aria-label="Select date"
                />
                <button onClick={() => setDate(addDaysISO(date, 1))} aria-label="Next day" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
                  <ChevronRight size={18} />
                </button>
                {date !== today && (
                  <button onClick={() => setDate(today)} className="ml-1 text-sm font-medium text-blue-600 hover:text-blue-700">
                    Today
                  </button>
                )}
              </div>
            )}
          </div>

          {can("Appointments", "create") && (
            <button
              onClick={() => setModal("book")}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus size={16} /> Book Appointment
            </button>
          )}
        </div>

        {scope === "day" && <p className="text-sm font-medium text-slate-700">{longDate(date)}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patient, ID or phone"
              className="w-64 rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} aria-label="Filter by doctor" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="all">All doctors</option>
            {names.length === 0 ? <option value="">No doctors registered</option> : names.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | AppointmentStatus)}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Time</th>
                {scope !== "day" && <th className="px-5 py-3">Date</th>}
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Doctor</th>
                <th className="px-5 py-3">Visit</th>
                <th className="px-5 py-3 text-right">Fee</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((a) => {
                const step = nextStep[a.status];
                const late = a.status === "Scheduled" && a.date === today && a.time < nowTime;
                const fee = fees[a.type];
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-800">{fmtTime(a.time)}</td>
                    {scope !== "day" && <td className="px-5 py-3 text-slate-600">{a.date}</td>}
                    <td className="px-5 py-3">
                      <p className="text-slate-800">{a.patient}</p>
                      <p className="text-xs text-slate-500">
                        <span className="text-blue-600">{a.id}</span>
                        {a.reason ? ` · ${a.reason}` : ""}
                      </p>
                      {labsByVisit.get(a.id) && (
                        <p className="mt-0.5 text-xs">
                          {labsByVisit.get(a.id)!.ready > 0 && <span className="mr-2 rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">Lab results ready</span>}
                          {labsByVisit.get(a.id)!.open > 0 && <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700">Lab pending</span>}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{a.doctor}</td>
                    <td className="px-5 py-3 text-slate-600">{a.type}</td>
                    <td className="px-5 py-3 text-right text-slate-600">{fee !== undefined ? formatNaira(fee) : "—"}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle[a.status]}`}>{a.status}</span>
                      {late && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700">Late</span>}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {canTriage && (a.status === "Checked in" || a.status === "In Progress") && (
                          <button
                            onClick={() => setTriageFor(a.id)}
                            title={triaged.has(a.id) ? "Vitals recorded. Record again" : "Record vitals"}
                            aria-label={`Record vitals for ${a.patient}`}
                            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${triaged.has(a.id) ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-rose-50 text-rose-700 hover:bg-rose-100"}`}
                          >
                            <HeartPulse size={13} /> Vitals
                          </button>
                        )}
                        {canNote && (a.status === "Checked in" || a.status === "In Progress" || a.status === "Completed") && (
                          <button
                            onClick={() => setNoteFor(a.id)}
                            title={noted.has(a.id) ? "Consultation note written. Add another" : "Write consultation note"}
                            aria-label={`Write consultation note for ${a.patient}`}
                            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${noted.has(a.id) ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}
                          >
                            <FileText size={13} /> {noted.has(a.id) ? "Noted" : "Note"}
                          </button>
                        )}
                        {can("Patients", "view") && (
                          <Link to={`/patients?open=${a.patientId}`} title="Open patient chart" aria-label={`Open ${a.patient}'s chart`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                            <FolderOpen size={15} />
                          </Link>
                        )}
                      {can("Appointments", "edit") && (
                        <>
                          {step && (
                            <button
                              onClick={() => setStatus(a.id, step.to)}
                              className="flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <CalendarCheck size={13} /> {step.label}
                            </button>
                          )}
                          {isActive(a.status) && a.status !== "Completed" && (
                            <button onClick={() => setModal(a.id)} title="Reschedule" aria-label={`Reschedule ${a.patient}`} className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600">
                              <Pencil size={15} />
                            </button>
                          )}
                          {a.status === "Scheduled" && (
                            <button onClick={() => setStatus(a.id, "No-show")} title="Mark no-show" aria-label={`Mark ${a.patient} no-show`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                              <UserX size={15} />
                            </button>
                          )}
                          {(a.status === "Scheduled" || a.status === "Checked in") && (
                            <button onClick={() => cancel(a)} title="Cancel" aria-label={`Cancel ${a.patient}'s appointment`} className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                              <X size={15} />
                            </button>
                          )}
                        </>
                      )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={scope === "day" ? 7 : 8} className="px-5 py-8 text-center text-slate-400">
                    No appointments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400">
          Check in → Start → Complete moves a patient through the visit. Fees come from the Price List; add them to the patient's invoice in Billing.
        </p>
      </div>

      {modal === "book" && (
        <AppointmentForm appointment={null} appointments={appointments} presetDate={scope === "day" ? date : today} fees={fees} onSave={save} onClose={() => setModal(null)} />
      )}
      {triageTarget && (
        <TriageForm
          appointment={triageTarget}
          onClose={() => setTriageFor(null)}
          onSaved={() => {
            setTriageFor(null);
            setNoteTick((n) => n + 1);
            say(`Vitals saved. The doctor will see them in the consultation note.`);
          }}
        />
      )}
      {noteTarget && (
        <ConsultationNote
          appointment={noteTarget}
          onClose={() => setNoteFor(null)}
          onSaved={(done, summary) => {
            if (done && noteTarget.status !== "Completed") setStatus(noteTarget.id, "Completed");
            setNoteFor(null);
            setNoteTick((n) => n + 1);
            say(summary);
          }}
        />
      )}
      {flash && <p role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-800 px-4 py-2 text-sm text-white shadow-lg">{flash}</p>}
      {editing && <AppointmentForm appointment={editing} appointments={appointments} presetDate={editing.date} fees={fees} onSave={save} onClose={() => setModal(null)} />}
    </div>
  );
}
