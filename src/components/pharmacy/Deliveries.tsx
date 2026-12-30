import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { ApiError } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { suppliersApi, type SupplierInput } from "../../services/suppliers";
import { logAudit } from "../../services/audit";
import Modal from "../billing/Modal";
import { formatDate, formatNaira } from "../../types/billing";
import { receiptValue, type StockReceipt, type Supplier } from "../../types/suppliers";

const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";
const message = (e: unknown) => (e instanceof ApiError ? e.message : "Couldn't reach the server.");
const csvCell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

function SupplierForm({ supplier, onSave, onClose }: { supplier: Supplier | null; onSave: (s: SupplierInput) => Promise<string | void>; onClose: () => void }) {
  const [v, setV] = useState({ name: supplier?.name ?? "", contact: supplier?.contact ?? "", phone: supplier?.phone ?? "", email: supplier?.email ?? "", address: supplier?.address ?? "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = v.name.trim();
    if (!name) return setError("Supplier name is required.");
    setBusy(true);
    setError("");
    const failed = await onSave({ name, contact: v.contact.trim(), phone: v.phone.trim(), email: v.email.trim(), address: v.address.trim() });
    if (failed) {
      setError(failed);
      setBusy(false);
    }
  };
  const f = (k: keyof typeof v, label: string, span = "") => (
    <label className={`block text-sm ${span}`}><span className="mb-1 block text-slate-600">{label}</span><input className={inputClass} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>
  );
  return (
    <Modal title={supplier ? "Edit supplier" : "Add supplier"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {f("name", "Supplier name", "sm:col-span-2")}
        {f("contact", "Contact person")}
        {f("phone", "Phone")}
        {f("email", "Email", "sm:col-span-2")}
        {f("address", "Address", "sm:col-span-2")}
        {error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
          <button type="submit" disabled={busy} className="disabled:opacity-50 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700">Save</button>
        </div>
      </form>
    </Modal>
  );
}

/** Pharmacy "Deliveries" tab: every stock-in with its batch, expiry, supplier and cost, plus the supplier list. */
export default function Deliveries() {
  const { can } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [receipts, setReceipts] = useState<StockReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);

  const reload = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([suppliersApi.list(), suppliersApi.receipts()]);
      setSuppliers(s);
      setReceipts(r);
      setLoadError("");
    } catch (e) {
      setLoadError(message(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const rows = receipts.filter((r) => supplierFilter === "all" || r.supplierId === supplierFilter);
  const total = rows.reduce((s, r) => s + receiptValue(r), 0);

  const save = async (data: SupplierInput): Promise<string | void> => {
    try {
      if (editing && editing !== "new") await suppliersApi.update(editing.id, data);
      else await suppliersApi.create(data);
    } catch (e) {
      return message(e);
    }
    setEditing(null);
    await reload();
  };
  const remove = async (s: Supplier) => {
    if (s.deliveries) return window.alert(`${s.name} has recorded deliveries, so it can't be deleted. Delivery records are kept.`);
    if (!window.confirm(`Delete supplier ${s.name}?`)) return;
    try {
      await suppliersApi.remove(s.id);
    } catch (e) {
      window.alert(message(e));
    }
    await reload();
  };

  const exportCsv = () => {
    const head = ["Date", "Drug", "Quantity", "Batch", "Expiry", "Supplier", "Unit cost", "Total cost", "Reference", "Received by"];
    const body = rows.map((r) => [r.date, r.drug, String(r.qty), r.batch ?? "", r.expiry, r.supplier ?? "", String(r.unitCost ?? ""), String(receiptValue(r)), r.reference ?? "", r.receivedBy]);
    const blob = new Blob([[head, ...body].map((l) => l.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stock-deliveries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    logAudit({ action: "Export", module: "Pharmacy", summary: `Exported ${rows.length} stock deliveries to CSV` });
  };

  return (
    <div className="space-y-5">
      {loading && <p className="text-sm text-slate-400">Loading suppliers and deliveries…</p>}
      {loadError && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Couldn't load suppliers and deliveries. {loadError} <button onClick={() => void reload()} className="font-medium underline">Try again</button>
        </p>
      )}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-800">Suppliers ({suppliers.length})</h2>
          {can("Pharmacy", "create") && <button onClick={() => setEditing("new")} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50"><Plus size={14} /> Add supplier</button>}
        </div>
        <ul className="divide-y divide-slate-100">
          {suppliers.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
              <div>
                <p className="font-medium text-slate-800">{s.name}</p>
                <p className="text-xs text-slate-500">{[s.contact, s.phone, s.email].filter(Boolean).join(" · ") || "No contact details"} · {s.deliveries ?? 0} deliveries</p>
              </div>
              <span className="flex gap-1">
                {can("Pharmacy", "edit") && <button onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`} className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"><Pencil size={15} /></button>}
                {can("Pharmacy", "delete") && <button onClick={() => void remove(s)} aria-label={`Delete ${s.name}`} className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></button>}
              </span>
            </li>
          ))}
          {!loading && !loadError && suppliers.length === 0 && <li className="px-5 py-6 text-center text-sm text-slate-400">No suppliers yet. Add one here, or while receiving stock.</li>}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-800">Deliveries <span className="ml-2 text-sm font-normal text-slate-500">{rows.length} · {formatNaira(total)}</span></h2>
          <div className="flex gap-2">
            <select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} aria-label="Filter by supplier" className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm">
              <option value="all">All suppliers</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button onClick={exportCsv} disabled={rows.length === 0} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"><Download size={14} /> CSV</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Drug</th><th className="px-5 py-3 text-right">Qty</th><th className="px-5 py-3">Batch</th><th className="px-5 py-3">Expiry</th><th className="px-5 py-3">Supplier</th><th className="px-5 py-3 text-right">Cost</th><th className="px-5 py-3">Ref</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r: StockReceipt) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 text-slate-600">{formatDate(r.date)}</td>
                  <td className="px-5 py-3 text-slate-800">{r.drug}<span className="block text-xs text-slate-400">by {r.receivedBy}</span></td>
                  <td className="px-5 py-3 text-right">{r.qty}</td>
                  <td className="px-5 py-3 text-slate-600">{r.batch ?? "—"}</td>
                  <td className="px-5 py-3 text-slate-600">{formatDate(r.expiry)}</td>
                  <td className="px-5 py-3 text-slate-600">{r.supplier ?? "—"}</td>
                  <td className="px-5 py-3 text-right">{r.unitCost !== undefined ? formatNaira(receiptValue(r)) : "—"}</td>
                  <td className="px-5 py-3 text-slate-500">{r.reference ?? "—"}</td>
                </tr>
              ))}
              {!loading && !loadError && rows.length === 0 && <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-400">No deliveries recorded yet. Use the receive button on a drug in Inventory.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {editing && <SupplierForm supplier={editing === "new" ? null : editing} onSave={save} onClose={() => setEditing(null)} />}
    </div>
  );
}
