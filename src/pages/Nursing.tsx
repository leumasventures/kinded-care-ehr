import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Circle, History, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Modal from "../components/billing/Modal";
import { nowHHmm } from "../types/appointments";
import { nursingApi, type Dose, type DoseStatus, type NursingNote, type NursingTask, type Vitals, type VitalsInput, type WardBoardRow } from "../services/nursing";
import { ApiError } from "../services/api";
import { WARD_NAMES, type WardName } from "../types/admissions";

// Everything on this page is read from, and saved to, the database. Other nurses' changes appear within a minute.

const VITALS_DUE_HOURS = 6;
const REFRESH_MS = 60_000;

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

const medStyle: Record<DoseStatus, string> = {
  Due: "bg-blue-50 text-blue-700",
  Given: "bg-emerald-50 text-emerald-700",
  Held: "bg-amber-50 text-amber-700",
  Refused: "bg-rose-50 text-rose-700",
};

type Tab = "vitals" | "meds" | "tasks" | "notes";

const pad = (n: number) => String(n).padStart(2, "0");
/** Today on the nurse's own calendar (YYYY-MM-DD). */
const localISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" });
const timeAgo = (ms: number) => {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  return h < 24 ? `${h} h ${mins % 60} min ago` : `${Math.floor(h / 24)} d ago`;
};
const vitalsMs = (v?: Vitals | null) => (v ? v.recordedMs ?? Date.parse(v.recordedAt) : NaN);
const noteMs = (n: NursingNote) => n.createdMs ?? Date.parse(n.createdAt);
const doseTime = (m: Dose) => (m.time === "STAT" ? hhmm(m.createdAt) : m.time);
const problem = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function VitalsForm({
  patientLabel,
  onSave,
  onClose,
}: {
  patientLabel: string;
  onSave: (v: Omit<VitalsInput, "patientId">) => Promise<void>;
  onClose: () => void;
}) {
  const [f, setF] = useState({ temp: "", sys: "", dia: "", pulse: "", resp: "", spo2: "", note: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, val: string) => setF((p) => ({ ...p, [k]: val }));
  const num = (s: string) => (s.trim() === "" ? undefined : Number(s));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const tempC = num(f.temp), bpSys = num(f.sys), bpDia = num(f.dia), pulse = num(f.pulse), respRate = num(f.resp), spo2 = num(f.spo2);
    const all = [tempC, bpSys, bpDia, pulse, respRate, spo2];
    if (all.every((x) => x === undefined)) return setError("Enter at least one reading.");
    if (all.some((x) => x !== undefined && Number.isNaN(x))) return setError("Readings must be numbers.");
    if ((bpSys === undefined) !== (bpDia === undefined)) return setError("Enter both systolic and diastolic blood pressure.");
    const outside = (x: number | undefined, lo: number, hi: number) => x !== undefined && (x < lo || x > hi);
    if (outside(tempC, 30, 45)) return setError("Temperature should be between 30 and 45 °C.");
    if (outside(pulse, 20, 250)) return setError("Pulse should be between 20 and 250.");
    if (outside(bpSys, 50, 300) || outside(bpDia, 20, 200)) return setError("Check the blood pressure values.");
    if (bpSys !== undefined && bpDia !== undefined && bpSys <= bpDia) return setError("Systolic should be higher than diastolic.");
    if (outside(respRate, 4, 60)) return setError("Respiratory rate should be between 4 and 60.");
    if (outside(spo2, 50, 100)) return setError("SpO₂ should be between 50 and 100 %.");
    setBusy(true);
    try {
      await onSave({ tempC, bpSys, bpDia, pulse, respRate, spo2, notes: f.note.trim() || undefined });
    } catch (err) {
      setError(problem(err, "Could not save the vitals."));
      setBusy(false);
    }
  };

  const box = (label: string, key: keyof typeof f, step = "1") => (
    <label className="block text-sm">
      <span className="mb-1 block text-slate-600">{label}</span>
      <input type="number" step={step} className={inputClass} value={f[key]} onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <Modal title={`Record vitals — ${patientLabel}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {box("Temperature (°C)", "temp", "0.1")}
          {box("Pulse (bpm)", "pulse")}
          {box("BP systolic (mmHg)", "sys")}
          {box("BP diastolic (mmHg)", "dia")}
          {box("Respiratory rate (/min)", "resp")}
          {box("SpO₂ (%)", "spo2")}
        </div>
        <label className="block text-sm">
          <span className="mb-1 block text-slate-600">Note (optional)</span>
          <input className={inputClass} value={f.note} onChange={(e) => set("note", e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
          <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">{busy ? "Saving..." : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

type ModalState = { type: "vitals"; id: string } | { type: "history"; id: string } | null;

export default function Nursing() {
  const { can } = useAuth();

  const [board, setBoard] = useState<WardBoardRow[]>([]);
  const [doses, setDoses] = useState<Dose[]>([]);
  const [tasks, setTasks] = useState<NursingTask[]>([]);
  const [notes, setNotes] = useState<NursingNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const loadAll = useCallback(async (silent = false) => {
    const results = await Promise.allSettled([nursingApi.board(), nursingApi.medRound(localISO()), nursingApi.tasks(), nursingApi.notes()]);
    if (results[0].status === "fulfilled") setBoard(results[0].value);
    if (results[1].status === "fulfilled") setDoses(results[1].value);
    if (results[2].status === "fulfilled") setTasks(results[2].value);
    if (results[3].status === "fulfilled") setNotes(results[3].value);
    const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    if (failed) {
      if (!silent) setLoadError(problem(failed.reason, "Could not load the nursing data."));
    } else {
      setLoadError("");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
    const timer = window.setInterval(() => void loadAll(true), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [loadAll]);

  const [tab, setTab] = useState<Tab>("vitals");
  const [ward, setWard] = useState<"all" | WardName>("all");
  const [pendingOnly, setPendingOnly] = useState(true);
  const [modal, setModal] = useState<ModalState>(null);
  const [history, setHistory] = useState<Vitals[] | null>(null);

  const [taskText, setTaskText] = useState("");
  const [taskPatient, setTaskPatient] = useState("");
  const [noteText, setNoteText] = useState("");
  const [notePatient, setNotePatient] = useState("");
  const [busy, setBusy] = useState(false);

  const patientOf = (id?: string | null) => board.find((p) => p.patientId === id);
  const label = (id?: string | null) => {
    const p = patientOf(id);
    return p ? `${p.patient} (${p.bed})` : "General";
  };

  const visible = useMemo(() => board.filter((p) => ward === "all" || p.ward === ward), [board, ward]);
  const visibleIds = useMemo(() => new Set(visible.map((p) => p.patientId)), [visible]);

  const alertsOf = (p: WardBoardRow) => p.latest?.alerts ?? [];
  const flagged = (p: WardBoardRow, ...fields: string[]) => alertsOf(p).some((a) => fields.includes(a.field));
  const isDue = (p: WardBoardRow) => {
    const t = vitalsMs(p.latest);
    return !p.latest || !Number.isFinite(t) || Date.now() - t > VITALS_DUE_HOURS * 3_600_000;
  };

  const now = nowHHmm();
  const isOverdue = (m: Dose) => m.status === "Due" && doseTime(m) < now;
  const visibleMeds = doses.filter((m) => visibleIds.has(m.patientId));

  const stats = [
    { label: "Patients on ward", value: visible.length, tone: "text-slate-800" },
    { label: "Vitals due", value: visible.filter(isDue).length, tone: "text-amber-600" },
    { label: "Needing attention", value: visible.filter((p) => alertsOf(p).length > 0).length, tone: "text-rose-600" },
    { label: "Meds overdue", value: visibleMeds.filter(isOverdue).length, tone: "text-rose-600" },
    { label: "Open tasks", value: tasks.filter((t) => !t.done && (!t.patientId || visibleIds.has(t.patientId))).length, tone: "text-blue-600" },
  ];

  const target = modal ? patientOf(modal.id) : undefined;

  useEffect(() => {
    if (modal?.type !== "history") {
      setHistory(null);
      return;
    }
    setHistory(null);
    nursingApi.vitals(modal.id, 100).then(setHistory).catch((e) => {
      setActionError(problem(e, "Could not load the vitals history."));
      setModal(null);
    });
  }, [modal]);

  const saveVitals = async (patientId: string, data: Omit<VitalsInput, "patientId">) => {
    await nursingApi.recordVitals({ patientId, ...data });
    setModal(null);
    await loadAll(true);
  };

  const giveMed = async (m: Dose, status: Exclude<DoseStatus, "Due">) => {
    let note: string | undefined;
    if (status !== "Given") {
      const why = window.prompt(`Why was ${m.drug} ${status.toLowerCase()}?`);
      if (!why || !why.trim()) return;
      note = why.trim();
    }
    setActionError("");
    try {
      await nursingApi.giveDose({ prescriptionId: m.rxId, outcome: status, slot: m.time, date: localISO(), note });
    } catch (e) {
      setActionError(problem(e, "Could not record the dose."));
    }
    await loadAll(true);
  };

  const addTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskText.trim() || busy) return;
    setBusy(true);
    setActionError("");
    try {
      await nursingApi.addTask({ text: taskText.trim(), patientId: taskPatient || undefined });
      setTaskText("");
      await loadAll(true);
    } catch (err) {
      setActionError(problem(err, "Could not add the task."));
    } finally {
      setBusy(false);
    }
  };

  const toggleTask = async (t: NursingTask) => {
    setActionError("");
    try {
      await nursingApi.setTaskDone(t.id, !t.done);
    } catch (e) {
      setActionError(problem(e, "Could not update the task."));
    }
    await loadAll(true);
  };

  const removeTask = async (t: NursingTask) => {
    if (!window.confirm("Delete this task?")) return;
    setActionError("");
    try {
      await nursingApi.deleteTask(t.id);
    } catch (e) {
      setActionError(problem(e, "Could not delete the task."));
    }
    await loadAll(true);
  };

  const addNote = async (e: FormEvent) => {
    e.preventDefault();
    const patientId = notePatient || board[0]?.patientId;
    if (!noteText.trim() || !patientId || busy) return;
    setBusy(true);
    setActionError("");
    try {
      await nursingApi.createNote({ patientId, note: noteText.trim() });
      setNoteText("");
      await loadAll(true);
    } catch (err) {
      setActionError(problem(err, "Could not save the note."));
    } finally {
      setBusy(false);
    }
  };

  const shownTasks = tasks.filter((t) => !t.patientId || visibleIds.has(t.patientId));
  const shownMeds = visibleMeds
    .filter((m) => !pendingOnly || m.status === "Due")
    .sort((a, b) => doseTime(a).localeCompare(doseTime(b)));
  const shownNotes = notes.filter((n) => visibleIds.has(n.patientId)).sort((a, b) => noteMs(b) - noteMs(a));

  const cell = (val: string | number | null | undefined, bad: boolean) => (
    <span className={bad ? "font-semibold text-rose-600" : "text-slate-600"}>{val ?? "—"}</span>
  );

  if (loading) return <p className="py-10 text-center text-sm text-slate-400">Loading the wards...</p>;

  return (
    <div className="space-y-4">
      {loadError && (
        <p role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          <span>{loadError}</span>
          <button type="button" onClick={() => void loadAll()} className="font-medium underline">Try again</button>
        </p>
      )}
      {actionError && (
        <p role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError("")} className="font-medium underline">Dismiss</button>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className={`mt-1 text-2xl font-semibold ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["vitals", "Vitals"],
              ["meds", "Medications"],
              ["tasks", "Tasks"],
              ["notes", "Notes"],
            ] as const
          ).map(([id, text]) => (
            <button key={id} onClick={() => setTab(id)} className={`rounded-md px-4 py-1.5 text-sm font-medium ${tab === id ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              {text}
            </button>
          ))}
        </div>
        <select value={ward} onChange={(e) => setWard(e.target.value as "all" | WardName)} aria-label="Filter by ward" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="all">All wards</option>
          {WARD_NAMES.map((w) => (
            <option key={w}>{w}</option>
          ))}
        </select>
      </div>

      {tab === "vitals" && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Patient</th>
                  <th className="px-5 py-3">Last recorded</th>
                  <th className="px-5 py-3">Temp</th>
                  <th className="px-5 py-3">BP</th>
                  <th className="px-5 py-3">Pulse</th>
                  <th className="px-5 py-3">Resp</th>
                  <th className="px-5 py-3">SpO₂</th>
                  <th className="px-5 py-3">Flags</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((p) => {
                  const l = p.latest;
                  const alerts = alertsOf(p);
                  const due = isDue(p);
                  const t = vitalsMs(l);
                  return (
                    <tr key={p.admissionId} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-800">{p.patient}</p>
                        <p className="text-xs text-slate-500">{p.ward} · {p.bed}</p>
                      </td>
                      <td className="px-5 py-3">
                        {l && Number.isFinite(t) ? (
                          <>
                            <p className="text-slate-600">{timeAgo(t)}</p>
                            <p className="text-xs text-slate-400">{l.recordedBy}</p>
                          </>
                        ) : (
                          <span className="text-slate-400">Never</span>
                        )}
                        {due && <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-700">Due</span>}
                      </td>
                      <td className="px-5 py-3">{cell(l?.tempC != null ? `${l.tempC}°C` : undefined, flagged(p, "tempC"))}</td>
                      <td className="px-5 py-3">{cell(l?.bpSys != null ? `${l.bpSys}/${l.bpDia}` : undefined, flagged(p, "bpSys", "bpDia"))}</td>
                      <td className="px-5 py-3">{cell(l?.pulse, flagged(p, "pulse"))}</td>
                      <td className="px-5 py-3">{cell(l?.respRate, flagged(p, "respRate"))}</td>
                      <td className="px-5 py-3">{cell(l?.spo2 != null ? `${l.spo2}%` : undefined, flagged(p, "spo2"))}</td>
                      <td className="px-5 py-3">
                        {alerts.length > 0 ? (
                          <span className="flex items-center gap-1 text-xs font-medium text-rose-700" title={alerts.map((a) => a.message).join(", ")}>
                            <AlertTriangle size={13} /> {alerts.length > 1 ? `${alerts[0].message} +${alerts.length - 1}` : alerts[0].message}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {can("Nursing", "create") && (
                            <button onClick={() => setModal({ type: "vitals", id: p.patientId })} className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                              Record
                            </button>
                          )}
                          <button onClick={() => setModal({ type: "history", id: p.patientId })} title="History" aria-label={`Vitals history for ${p.patient}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
                            <History size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-5 py-8 text-center text-slate-400">No admitted patients in this ward.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-400">
            Vitals are due after {VITALS_DUE_HOURS} hours. Flags are a guide to spot patients who may need review; use clinical judgement and your hospital's early-warning protocol. Patients come from the admissions list.
          </p>
        </>
      )}

      {tab === "meds" && (
        <>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              Show pending only
            </label>
            <p className="text-xs text-slate-500">Today's doses come from the doctors' prescriptions for admitted patients. To change a drug, the doctor edits it in the patient's chart.</p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Time</th>
                  <th className="px-5 py-3">Patient</th>
                  <th className="px-5 py-3">Medication</th>
                  <th className="px-5 py-3">Route</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shownMeds.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-800">{doseTime(m)}{m.time === "STAT" && <span className="ml-1 text-xs font-normal text-slate-400">stat</span>}</td>
                    <td className="px-5 py-3 text-slate-700">{m.patient} ({m.bed})</td>
                    <td className="px-5 py-3 text-slate-600">{m.drug} · {m.dose}</td>
                    <td className="px-5 py-3 text-slate-600">{m.route}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${medStyle[m.status]}`}>{m.status}</span>
                      {isOverdue(m) && <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-xs font-medium text-rose-700">Overdue</span>}
                      {m.status !== "Due" && m.doneBy && <p className="mt-1 text-xs text-slate-400">{m.doneBy}{m.doneAt ? `, ${clock(m.doneAt)}` : ""}</p>}
                    </td>
                    <td className="px-5 py-3">
                      {can("Nursing", "edit") && m.status === "Due" && (
                        <div className="flex justify-end gap-1">
                          <button onClick={() => void giveMed(m, "Given")} className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100">Give</button>
                          <button onClick={() => void giveMed(m, "Held")} className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100">Hold</button>
                          <button onClick={() => void giveMed(m, "Refused")} className="rounded-md bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100">Refused</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {shownMeds.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-400">No medications to show.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "tasks" && (
        <div className="space-y-4">
          {can("Nursing", "create") && (
            <form onSubmit={addTask} className="flex flex-wrap gap-2">
              <input value={taskText} onChange={(e) => setTaskText(e.target.value)} placeholder="Add a task for this shift" className={`${inputClass} min-w-60 flex-1`} />
              <select value={taskPatient} onChange={(e) => setTaskPatient(e.target.value)} aria-label="Patient (optional)" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="">General</option>
                {visible.map((p) => (
                  <option key={p.patientId} value={p.patientId}>{p.patient} ({p.bed})</option>
                ))}
              </select>
              <button type="submit" disabled={busy} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
                <Plus size={16} /> Add
              </button>
            </form>
          )}
          <section className="rounded-xl border border-slate-200 bg-white">
            <ul className="divide-y divide-slate-100">
              {shownTasks.map((t) => (
                <li key={t.id} className="flex items-start gap-3 px-5 py-3">
                  <button
                    disabled={!can("Nursing", "edit")}
                    onClick={() => void toggleTask(t)}
                    aria-label={t.done ? "Mark as not done" : "Mark as done"}
                    className="mt-0.5 shrink-0 disabled:cursor-default"
                  >
                    {t.done ? <CheckCircle2 size={18} className="text-emerald-600" /> : <Circle size={18} className="text-slate-300 hover:text-slate-400" />}
                  </button>
                  <div className="flex-1">
                    <p className={`text-sm ${t.done ? "text-slate-400 line-through" : "text-slate-700"}`}>{t.text}</p>
                    <p className="text-xs text-slate-400">{label(t.patientId)} · added by {t.createdBy}{t.done && t.doneBy ? ` · done by ${t.doneBy}` : ""}</p>
                  </div>
                  {can("Nursing", "delete") && (
                    <button onClick={() => void removeTask(t)} aria-label="Delete task" className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              ))}
              {shownTasks.length === 0 && <li className="px-5 py-8 text-center text-sm text-slate-400">No tasks.</li>}
            </ul>
          </section>
        </div>
      )}

      {tab === "notes" && (
        <div className="space-y-4">
          {can("Nursing", "create") && (
            <form onSubmit={addNote} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap gap-2">
                <select value={notePatient || board[0]?.patientId || ""} onChange={(e) => setNotePatient(e.target.value)} aria-label="Patient" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                  {board.map((p) => (
                    <option key={p.patientId} value={p.patientId}>{p.patient} ({p.bed})</option>
                  ))}
                </select>
                <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Write a nursing / handover note" className={`${inputClass} min-w-60 flex-1`} />
                <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">Add note</button>
              </div>
            </form>
          )}
          <section className="rounded-xl border border-slate-200 bg-white">
            <ul className="divide-y divide-slate-100">
              {shownNotes.map((n) => (
                <li key={n.id} className="px-5 py-3">
                  <p className="text-sm text-slate-700">{n.note}</p>
                  <p className="mt-1 text-xs text-slate-400">{label(n.patientId)} · {n.author ?? "Unknown"} · {Number.isFinite(noteMs(n)) ? timeAgo(noteMs(n)) : ""}</p>
                </li>
              ))}
              {shownNotes.length === 0 && <li className="px-5 py-8 text-center text-sm text-slate-400">No notes yet.</li>}
            </ul>
          </section>
        </div>
      )}

      {modal?.type === "vitals" && target && (
        <VitalsForm patientLabel={`${target.patient} (${target.bed})`} onSave={(d) => saveVitals(target.patientId, d)} onClose={() => setModal(null)} />
      )}

      {modal?.type === "history" && target && (
        <Modal title={`Vitals history — ${target.patient}`} onClose={() => setModal(null)} wide>
          {history === null ? (
            <p className="py-6 text-center text-sm text-slate-400">Loading...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">When</th>
                    <th className="py-2 pr-4">Temp</th>
                    <th className="py-2 pr-4">BP</th>
                    <th className="py-2 pr-4">Pulse</th>
                    <th className="py-2 pr-4">Resp</th>
                    <th className="py-2 pr-4">SpO₂</th>
                    <th className="py-2">By / note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2 pr-4 text-slate-600">{Number.isFinite(vitalsMs(v)) ? timeAgo(vitalsMs(v)) : "—"}</td>
                      <td className="py-2 pr-4 text-slate-700">{v.tempC != null ? `${v.tempC}°C` : "—"}</td>
                      <td className="py-2 pr-4 text-slate-700">{v.bpSys != null ? `${v.bpSys}/${v.bpDia}` : "—"}</td>
                      <td className="py-2 pr-4 text-slate-700">{v.pulse ?? "—"}</td>
                      <td className="py-2 pr-4 text-slate-700">{v.respRate ?? "—"}</td>
                      <td className="py-2 pr-4 text-slate-700">{v.spo2 != null ? `${v.spo2}%` : "—"}</td>
                      <td className="py-2 text-xs text-slate-500">{v.recordedBy}{v.notes ? ` — ${v.notes}` : ""}</td>
                    </tr>
                  ))}
                  {history.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400">No readings yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
