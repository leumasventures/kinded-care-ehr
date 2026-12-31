import DoctorSelect from "../components/DoctorSelect";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, FileText, FlaskConical, Plus, Search, X } from "lucide-react";
import { laboratoryApi, type LabOrderInput, type LabResultRow } from "../services/laboratory";
import { ApiError } from "../services/api";
import { useAuth } from "../context/AuthContext";
import Modal from "../components/billing/Modal";
import PatientPicker from "../components/patients/PatientPicker";
import type { Patient } from "../types/patients";
import LabReportPrint from "../components/lab/LabReportPrint";
import { formatDate, formatNaira } from "../types/billing";
import { FLAGS, LAB_STATUSES, STATUS_LABEL, type Flag, type LabOrder, type LabStatus, type LabTest, type Priority } from "../types/laboratory";

const statusStyle: Record<LabStatus, string> = {
  Ordered: "bg-slate-100 text-slate-600",
  Collected: "bg-violet-50 text-violet-700",
  Resulted: "bg-emerald-50 text-emerald-700",
  Cancelled: "bg-rose-50 text-rose-700",
};

const statusWeight: Record<LabStatus, number> = { Ordered: 0, Collected: 1, Resulted: 2, Cancelled: 3 };
const priorityWeight: Record<Priority, number> = { Stat: 0, Urgent: 1, Routine: 2 };

const problem = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

// onSave returns an error message to show, or null when it worked.
function NewOrderForm({ onSave, onClose }: { onSave: (o: LabOrderInput) => Promise<string | null>; onClose: () => void }) {
  const [catalog, setCatalog] = useState<{ id: string; name: string; price: number }[]>([]);
  const [catalogError, setCatalogError] = useState("");
  useEffect(() => {
    let live = true;
    laboratoryApi
      .tests()
      .then((tests) => {
        if (!live) return;
        setCatalog((tests || []).map((t) => ({ id: String(t.id), name: t.name, price: Number(t.price) || 0 })));
        if (!(tests || []).length) setCatalogError("No laboratory tests on the price list yet. Add items with category Laboratory under Price List.");
      })
      .catch((e) => live && setCatalogError(e instanceof ApiError ? e.message : "Could not load lab tests."));
    return () => {
      live = false;
    };
  }, []);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [requestedBy, setRequestedBy] = useState("");
  const [priority, setPriority] = useState<Priority>("Routine");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const visible = catalog.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const chosen = catalog.filter((p) => selected.includes(p.id));
  const total = chosen.reduce((s, p) => s + p.price, 0);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!patient) return setError("Choose a registered patient. New patients must be registered first.");
    if (chosen.length === 0) return setError("Select at least one test.");
    if (!requestedBy) return setError("Choose the doctor who requested the tests.");
    setBusy(true);
    setError("");
    const failed = await onSave({ patientId: patient.id, requestedBy, priority, clinicalNotes: note.trim() || undefined, testIds: chosen.map((p) => p.id) });
    setBusy(false);
    if (failed) setError(failed);
  };

  return (
    <Modal title="New Lab Order" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-1">
            <PatientPicker value={patient} onChange={setPatient} autoFocus showAllergies />
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Requested by</span>
            <DoctorSelect className={inputClass} value={requestedBy} onChange={setRequestedBy} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Priority</span>
            <select className={inputClass} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option>Routine</option>
              <option>Urgent</option>
              <option>Stat</option>
            </select>
          </label>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block text-slate-600">Clinical note (optional)</span>
          <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-700">Tests ({selected.length} selected)</span>
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter tests"
              className="w-48 rounded-lg border border-slate-200 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
            {visible.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                <span className="flex-1 text-slate-700">{p.name}</span>
                <span className="text-slate-500">{formatNaira(p.price)}</span>
              </label>
            ))}
            {visible.length === 0 && <p className="px-3 py-4 text-center text-sm text-slate-400">No matching tests.</p>}
          </div>
        </div>

        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          Total: <span className="font-semibold text-slate-800">{formatNaira(total)}</span> (added to the patient's invoice when you create the order)
        </p>
        {catalogError && <p className="text-sm text-amber-700">{catalogError}</p>}
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="disabled:opacity-60 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700">
            {busy ? "Saving…" : "Create Order"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ResultsForm({ order, onSave, onClose }: { order: LabOrder; onSave: (rows: LabResultRow[]) => Promise<string | null>; onClose: () => void }) {
  const [tests, setTests] = useState<LabTest[]>(order.tests.map((t) => ({ ...t, flag: t.flag ?? "Normal" })));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (id: number, patch: Partial<LabTest>) => setTests((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (tests.some((t) => !t.result?.trim())) return setError("Enter a result for every test.");
    if (!window.confirm("Save these results to the patient's chart? They can't be edited afterwards.")) return;
    setBusy(true);
    setError("");
    const failed = await onSave(tests.map((t) => ({ testId: t.id, value: t.result!.trim(), unit: t.unit?.trim() || undefined, referenceRange: t.referenceRange?.trim() || undefined, flag: t.flag ?? "Normal" })));
    setBusy(false);
    if (failed) setError(failed);
  };

  return (
    <Modal title={`Results — ${order.id} · ${order.patient}`} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        {tests.map((t) => (
          <div key={t.id} className="rounded-lg border border-slate-200 p-4">
            <p className="mb-3 text-sm font-medium text-slate-800">{t.name}</p>
            <div className="grid gap-3 sm:grid-cols-12">
              <input className={`${inputClass} sm:col-span-5`} placeholder="Result" value={t.result ?? ""} onChange={(e) => update(t.id, { result: e.target.value })} aria-label={`${t.name} result`} />
              <input className={`${inputClass} sm:col-span-2`} placeholder="Unit" value={t.unit ?? ""} onChange={(e) => update(t.id, { unit: e.target.value })} aria-label={`${t.name} unit`} />
              <input className={`${inputClass} sm:col-span-3`} placeholder="Reference range" value={t.referenceRange ?? ""} onChange={(e) => update(t.id, { referenceRange: e.target.value })} aria-label={`${t.name} reference range`} />
              <select className={`${inputClass} sm:col-span-2`} value={t.flag ?? "Normal"} onChange={(e) => update(t.id, { flag: e.target.value as Flag })} aria-label={`${t.name} flag`}>
                {FLAGS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </div>
          </div>
        ))}
        <p className="text-xs text-slate-400">Use the reference ranges from your own analyser or lab protocol.</p>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="disabled:opacity-60 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700">
            {busy ? "Saving…" : "Save results"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

type ModalState = { type: "new" } | { type: "results" | "report"; order: LabOrder } | null;

export default function Laboratory() {
  const { can } = useAuth();
  const [note, setNote] = useState("");
  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<"All" | LabStatus>("All");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<ModalState>(null);

  const reload = useCallback(async () => {
    try {
      setOrders(await laboratoryApi.list({ limit: 500 }));
      setLoadError("");
    } catch (e) {
      setLoadError(problem(e, "Could not load lab orders."));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const say = (m: string) => {
    setNote(m);
    window.setTimeout(() => setNote(""), 6000);
  };

  const counts = useMemo(() => {
    const m = new Map<LabStatus, number>();
    orders.forEach((o) => m.set(o.status, (m.get(o.status) ?? 0) + 1));
    return m;
  }, [orders]);

  const isOpen = (o: LabOrder) => o.status === "Ordered" || o.status === "Collected";
  const urgentOpen = orders.filter((o) => o.priority !== "Routine" && isOpen(o)).length;

  const rows = orders
    .filter((o) => filter === "All" || o.status === filter)
    .filter((o) => {
      const q = query.trim().toLowerCase();
      return !q || o.patient.toLowerCase().includes(q) || o.id.toLowerCase().includes(q) || o.tests.some((t) => t.name.toLowerCase().includes(q));
    })
    .sort((a, b) => statusWeight[a.status] - statusWeight[b.status] || priorityWeight[a.priority] - priorityWeight[b.priority] || b.orderedAt.localeCompare(a.orderedAt));

  // Runs one change on the server, then re-reads the list so it shows what was saved.
  const act = async (action: () => Promise<string>) => {
    try {
      say(await action());
    } catch (e) {
      say(problem(e, "Could not update the order."));
    }
    await reload();
  };

  const collect = (o: LabOrder) =>
    act(async () => {
      await laboratoryApi.collect(o.id);
      return `Sample collected for ${o.id}.`;
    });

  const review = (o: LabOrder) =>
    act(async () => {
      await laboratoryApi.review(o.id);
      return `${o.id} marked as reviewed.`;
    });

  const cancel = (o: LabOrder) => {
    if (!window.confirm(`Cancel lab order ${o.id} for ${o.patient}? Its charge will be taken off the invoice.`)) return;
    void act(async () => {
      // The server takes the charge off the invoice in the same step as the cancellation.
      const res = (await laboratoryApi.cancel(o.id, "Cancelled by lab")) as unknown as { charges?: { removed: number; amount: number; blocked: number } };
      if (res.charges?.removed) return `Order cancelled. ${formatNaira(res.charges.amount)} taken off the bill.`;
      if (res.charges?.blocked) return "Order cancelled, but the bill is already paid. Adjust it in Billing.";
      return "Order cancelled.";
    });
  };

  // The list carries test names only, so the full order is fetched before showing results.
  const openOrder = async (type: "results" | "report", id: string) => {
    try {
      setModal({ type, order: await laboratoryApi.get(id) });
    } catch (e) {
      say(problem(e, "Could not open the order."));
    }
  };

  const create = async (input: LabOrderInput) => {
    let charged: { invoiceId: string; amount: number } | null | undefined;
    try {
      charged = (await laboratoryApi.create(input)).charged as typeof charged;
    } catch (e) {
      return problem(e, "Could not create the lab order.");
    }
    setModal(null);
    say(charged ? `${formatNaira(charged.amount)} charged to invoice ${charged.invoiceId}.` : "Order saved. No charge was added (check the test prices in the Price List).");
    await reload();
    return null;
  };

  const saveResults = async (order: LabOrder, results: LabResultRow[]) => {
    let critical: boolean | undefined;
    try {
      critical = (await laboratoryApi.results(order.id, results)).critical;
    } catch (e) {
      return problem(e, "Could not save the results.");
    }
    setModal(null);
    say(critical ? `CRITICAL result saved for ${order.patient}. Call the requesting doctor now.` : `Results saved and posted to ${order.patient}'s chart.`);
    await reload();
    return null;
  };

  return (
    <div className="space-y-4">
      {loading && <p className="text-sm text-slate-500">Loading lab orders…</p>}
      {loadError && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700">{loadError}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(["All", ...LAB_STATUSES] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                filter === s ? "bg-blue-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {s === "All" ? s : STATUS_LABEL[s]} ({s === "All" ? orders.length : counts.get(s) ?? 0})
            </button>
          ))}
        </div>
        {can("Laboratory", "create") && (
          <button onClick={() => setModal({ type: "new" })} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <Plus size={16} /> New Lab Order
          </button>
        )}
      </div>

      {urgentOpen > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <FlaskConical size={16} /> {urgentOpen} urgent order{urgentOpen > 1 ? "s" : ""} still open.
        </div>
      )}

      <div className="relative w-72 max-w-full">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search patient, order or test"
          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Order</th>
              <th className="px-5 py-3">Patient</th>
              <th className="px-5 py-3">Tests</th>
              <th className="px-5 py-3">Requested by</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3 text-right">Fee</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((o) => (
              <tr key={o.id} className="hover:bg-slate-50">
                <td className="px-5 py-3 font-medium text-blue-600">
                  {o.id}
                  {o.priority !== "Routine" && <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-xs font-medium text-rose-700">{o.priority}</span>}
                </td>
                <td className="px-5 py-3 text-slate-800">{o.patient}</td>
                <td className="px-5 py-3 text-slate-600">
                  {o.tests[0]?.name}
                  {o.tests.length > 1 && <span className="ml-1 text-xs text-slate-400" title={o.tests.map((t) => t.name).join(", ")}>+{o.tests.length - 1} more</span>}
                </td>
                <td className="px-5 py-3 text-slate-600">{o.requestedBy ?? "—"}</td>
                <td className="px-5 py-3 text-slate-600">{formatDate(o.orderedAt.slice(0, 10))}</td>
                <td className="px-5 py-3 text-right text-slate-600">{o.charged ? formatNaira(o.charged) : "—"}</td>
                <td className="px-5 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle[o.status]}`}>{STATUS_LABEL[o.status]}</span>
                  {o.critical && <span className="ml-1 rounded bg-rose-600 px-1.5 py-0.5 text-xs font-medium text-white">Critical</span>}
                  {o.status === "Resulted" && o.reviewedAt && <span className="ml-1 text-xs text-slate-400">reviewed</span>}
                </td>
                <td className="px-5 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {can("Laboratory", "edit") && o.status === "Ordered" && (
                      <button onClick={() => void collect(o)} className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">Collect sample</button>
                    )}
                    {can("Laboratory", "edit") && o.status === "Collected" && (
                      <button onClick={() => void openOrder("results", o.id)} className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100">Enter results</button>
                    )}
                    {o.status === "Resulted" && (
                      <button onClick={() => void openOrder("report", o.id)} title="View / print report" aria-label={`View report for ${o.id}`} className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600">
                        <FileText size={16} />
                      </button>
                    )}
                    {can("Laboratory", "edit") && o.status === "Resulted" && !o.reviewedAt && (
                      <button onClick={() => void review(o)} title="Mark as reviewed by a doctor" aria-label={`Mark ${o.id} reviewed`} className="rounded-md p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600">
                        <Check size={16} />
                      </button>
                    )}
                    {can("Laboratory", "edit") && isOpen(o) && (
                      <button onClick={() => cancel(o)} title="Cancel order" aria-label={`Cancel ${o.id}`} className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                        <X size={15} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-8 text-center text-slate-400">
                  No lab orders found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {note && <p role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-800 px-4 py-2 text-sm text-white shadow-lg">{note}</p>}
      <p className="text-xs text-slate-400">Collect sample → Enter results → Results ready. Stat and urgent orders sort to the top of each stage.</p>

      {modal?.type === "new" && <NewOrderForm onSave={create} onClose={() => setModal(null)} />}
      {modal?.type === "results" && <ResultsForm order={modal.order} onSave={(r) => saveResults(modal.order, r)} onClose={() => setModal(null)} />}
      {modal?.type === "report" && <LabReportPrint order={modal.order} onClose={() => setModal(null)} />}
    </div>
  );
}
