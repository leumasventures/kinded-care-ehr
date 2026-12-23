import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Printer, Search } from "lucide-react";
import { claimsApi, type ClaimableGroup } from "../services/claims";
import { ApiError } from "../services/api";
import { useAuth } from "../context/AuthContext";
import Modal from "../components/billing/Modal";
import ClaimPrint from "../components/billing/ClaimPrint";
import { formatDate, formatNaira, todayISO } from "../types/billing";
import { CLAIM_STATUSES, claimOutstanding, claimTotal, type Claim, type ClaimStatus } from "../types/claims";

const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";
const badge: Record<ClaimStatus, string> = {
  Draft: "bg-slate-100 text-slate-600",
  Submitted: "bg-sky-50 text-sky-700",
  Approved: "bg-amber-50 text-amber-800",
  Rejected: "bg-rose-50 text-rose-700",
  Paid: "bg-emerald-50 text-emerald-700",
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const daysSince = (iso?: string) => (iso ? Math.max(0, Math.round((Date.parse(`${todayISO()}T00:00:00`) - Date.parse(`${iso}T00:00:00`)) / 86_400_000)) : 0);

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Couldn't reach the server. Check your connection and try again.");

function NewClaim({ groups, onCreate, onClose }: { groups: ClaimableGroup[]; onCreate: (c: { payer: string; type: string; ids: string[] }) => Promise<string | void>; onClose: () => void }) {
  const [payer, setPayer] = useState(groups[0]?.payer ?? "");
  const group = groups.find((g) => g.payer === payer) ?? groups[0];
  const [ids, setIds] = useState<string[] | null>(null);
  const chosen = ids ?? group?.rows.map((r) => r.invoice.id) ?? []; // everything ticked until the user changes it
  const total = group ? group.rows.filter((r) => chosen.includes(r.invoice.id)).reduce((s, r) => s + r.balance, 0) : 0;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!group || chosen.length === 0 || busy) return;
    setBusy(true);
    setError("");
    const err = await onCreate({ payer: group.payer, type: group.payerType, ids: chosen });
    if (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Modal title="New claim" onClose={onClose} wide>
      {groups.length === 0 ? (
        <p className="text-sm text-slate-500">No unpaid invoices for insured patients are waiting for a claim. A patient's insurer is set on their patient record.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">Insurer / HMO / company</span>
            <select className={inputClass} value={group?.payer ?? ""} onChange={(e) => { setPayer(e.target.value); setIds(null); }}>
              {groups.map((g) => <option key={g.payer} value={g.payer}>{g.payer} ({g.payerType}, {g.rows.length} invoice{g.rows.length === 1 ? "" : "s"})</option>)}
            </select>
          </label>
          <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
            {group?.rows.map((r) => (
              <li key={r.invoice.id}>
                <label className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="flex items-center gap-2">
                    <input type="checkbox" checked={chosen.includes(r.invoice.id)} onChange={() => setIds(chosen.includes(r.invoice.id) ? chosen.filter((x) => x !== r.invoice.id) : [...chosen, r.invoice.id])} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                    <span>
                      <span className="block text-slate-800">{r.invoice.patient} · {r.invoice.number}</span>
                      <span className="block text-xs text-slate-500">{formatDate(r.invoice.date)}{r.memberId ? ` · Member ${r.memberId}` : " · no member ID on file"}</span>
                    </span>
                  </span>
                  <span className="font-medium text-slate-800">{formatNaira(r.balance)}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-sm text-slate-600">{chosen.length} invoice{chosen.length === 1 ? "" : "s"} · <span className="font-semibold text-slate-800">{formatNaira(total)}</span></p>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Cancel</button>
            <button type="submit" disabled={chosen.length === 0 || busy} className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">Create draft claim</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function ClaimDetail({ claim, canEdit, onChange, onDelete, onPrint, onClose }: { claim: Claim; canEdit: boolean; onChange: (action: () => Promise<unknown>) => Promise<string | void>; onDelete: () => Promise<string | void>; onPrint: () => void; onClose: () => void }) {
  const total = claimTotal(claim);
  const outstanding = claimOutstanding(claim);
  const [submittedOn, setSubmittedOn] = useState(todayISO());
  const [reference, setReference] = useState(claim.reference ?? "");
  const [approved, setApproved] = useState(String(total));
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState(String(outstanding));
  const [payDate, setPayDate] = useState(todayISO());
  const [payRef, setPayRef] = useState("");
  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);

  const done = async (result: Promise<string | void>) => {
    setBusy(true);
    setError("");
    const err = await result;
    if (err) setError(err);
    setBusy(false);
  };
  const act = (action: () => Promise<unknown>) => {
    if (!busy) void done(onChange(action));
  };

  return (
    <Modal title={`${claim.number} · ${claim.payer}`} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge[claim.status]}`}>{claim.status}</span>
          <span className="text-slate-600">Claimed {formatNaira(total)}{claim.approvedAmount !== undefined && ` · Approved ${formatNaira(claim.approvedAmount)}`} · Received {formatNaira(claim.receivedAmount)} · <span className="font-medium text-slate-800">Outstanding {formatNaira(outstanding)}</span></span>
          <button onClick={onPrint} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"><Printer size={14} /> Print schedule</button>
        </div>
        {claim.rejectionReason && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">Rejected: {claim.rejectionReason}</p>}

        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Patient</th><th className="px-3 py-2">Member ID</th><th className="px-3 py-2 text-right">Amount</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {claim.lines.map((l) => <tr key={l.invoiceId}><td className="px-3 py-2">{l.number}</td><td className="px-3 py-2">{l.patient}</td><td className="px-3 py-2 text-slate-500">{l.memberId ?? "—"}</td><td className="px-3 py-2 text-right">{formatNaira(l.amount)}</td></tr>)}
          </tbody>
        </table>

        {canEdit && claim.status === "Draft" && (
          <form onSubmit={(e) => { e.preventDefault(); act(() => claimsApi.submit(claim.id, { submittedOn, reference: reference.trim() || undefined })); }} className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
            <label className="text-sm"><span className="mb-1 block text-slate-600">Date sent</span><input type="date" className={inputClass} value={submittedOn} max={todayISO()} onChange={(e) => setSubmittedOn(e.target.value)} /></label>
            <label className="text-sm"><span className="mb-1 block text-slate-600">Payer's reference (optional)</span><input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} /></label>
            <div className="flex items-end gap-2">
              <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Mark as submitted</button>
              <button type="button" disabled={busy} onClick={() => void done(onDelete())} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50">Delete draft</button>
            </div>
          </form>
        )}

        {canEdit && claim.status === "Submitted" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <form onSubmit={(e) => { e.preventDefault(); const n = Number(approved); if (!(n > 0) || n > total) return setError(`Enter an approved amount between ₦1 and ${formatNaira(total)}.`); act(() => claimsApi.approve(claim.id, round2(n))); }} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <label className="block text-sm"><span className="mb-1 block text-slate-600">Amount approved by the payer</span><input type="number" step="0.01" className={inputClass} value={approved} onChange={(e) => setApproved(e.target.value)} /></label>
              <button type="submit" disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">Record approval</button>
            </form>
            <form onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < 3) return setError("Say why the payer rejected it."); act(() => claimsApi.reject(claim.id, reason.trim())); }} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <label className="block text-sm"><span className="mb-1 block text-slate-600">Reason for rejection</span><input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
              <button type="submit" disabled={busy} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50">Record rejection</button>
            </form>
          </div>
        )}

        {canEdit && claim.status === "Approved" && outstanding > 0 && (
          <form onSubmit={(e) => { e.preventDefault(); const n = round2(Number(amount)); if (!(n > 0) || n > outstanding) return setError(`Enter an amount between ₦1 and ${formatNaira(outstanding)}.`); if (payDate > todayISO()) return setError("The payment date can't be in the future."); act(() => claimsApi.pay(claim.id, { amount: n, date: payDate, reference: payRef.trim() || undefined })); }} className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-4">
            <label className="text-sm"><span className="mb-1 block text-slate-600">Amount received</span><input type="number" step="0.01" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
            <label className="text-sm"><span className="mb-1 block text-slate-600">Date</span><input type="date" className={inputClass} value={payDate} max={todayISO()} onChange={(e) => setPayDate(e.target.value)} /></label>
            <label className="text-sm"><span className="mb-1 block text-slate-600">Transfer reference</span><input className={inputClass} value={payRef} onChange={(e) => setPayRef(e.target.value)} /></label>
            <div className="flex items-end"><button type="submit" disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">Record payment</button></div>
            <p className="text-xs text-slate-500 sm:col-span-4">The money is applied to the invoices on this claim, oldest first, as "HMO / Insurance" payments.</p>
          </form>
        )}
        {claim.status === "Paid" && claim.approvedAmount !== undefined && claim.approvedAmount < total && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">The payer approved {formatNaira(round2(total - claim.approvedAmount))} less than claimed. That balance is still open on the invoices. Collect it from the patient or write it off in Billing.</p>
        )}

        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <details className="text-sm text-slate-600">
          <summary className="cursor-pointer font-medium">History ({claim.history.length})</summary>
          <ul className="mt-2 space-y-1">
            {claim.history.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString("en-NG")} · {h.by}: {h.text}</li>)}
          </ul>
        </details>
      </div>
    </Modal>
  );
}

export default function Claims() {
  const { can } = useAuth();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [groups, setGroups] = useState<ClaimableGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const reload = useCallback(async () => {
    try {
      const [list, claimable] = await Promise.all([claimsApi.list(), claimsApi.claimable()]);
      setClaims(list);
      setGroups(claimable);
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
  const [status, setStatus] = useState<"all" | ClaimStatus>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [printing, setPrinting] = useState<Claim | null>(null);

  const open = claims.find((c) => c.id === openId);
  const rows = claims
    .filter((c) => (status === "all" || c.status === status) && (!query.trim() || `${c.number} ${c.payer} ${c.reference ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a, b) => b.createdAt - a.createdAt);
  const awaiting = claims.reduce((s, c) => s + claimOutstanding(c), 0);
  const unclaimed = groups.reduce((s, g) => s + g.rows.reduce((t, r) => t + r.balance, 0), 0);

  // The screen only changes after the server has saved. It is re-read after a failure too, in case someone else got there first.
  const update = async (action: () => Promise<unknown>): Promise<string | void> => {
    try {
      await action();
    } catch (e) {
      await reload();
      return message(e);
    }
    await reload();
  };

  const create = async ({ payer, type, ids }: { payer: string; type: string; ids: string[] }) => {
    let id = "";
    const err = await update(async () => {
      id = (await claimsApi.create({ payer, payerType: type, invoiceIds: ids })).id;
    });
    if (err) return err;
    setCreating(false);
    setOpenId(id);
  };

  const remove = async (c: Claim) => {
    if (!window.confirm(`Delete draft claim ${c.number}? Its invoices go back to the unclaimed list.`)) return;
    const err = await update(() => claimsApi.remove(c.id));
    if (err) return err;
    setOpenId(null);
  };

  return (
    <div className="space-y-5">
      {loading && <p className="text-sm text-slate-500">Loading claims…</p>}
      {loadError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{loadError} The figures below may be out of date.</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Owed by payers</p><p className="mt-1 text-2xl font-semibold text-slate-800">{formatNaira(awaiting)}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Not yet claimed</p><p className="mt-1 text-2xl font-semibold text-amber-700">{formatNaira(unclaimed)}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Rejected claims</p><p className="mt-1 text-2xl font-semibold text-rose-700">{claims.filter((c) => c.status === "Rejected").length}</p></div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search claim, payer or reference" className={`${inputClass} w-72 pl-9`} /></div>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="all">All statuses</option>{CLAIM_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        {can("Billing", "create") && <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"><Plus size={16} /> New claim</button>}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Claim</th><th className="px-5 py-3">Payer</th><th className="px-5 py-3 text-right">Invoices</th><th className="px-5 py-3 text-right">Claimed</th><th className="px-5 py-3 text-right">Received</th><th className="px-5 py-3 text-right">Outstanding</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Waiting</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((c) => (
              <tr key={c.id} onClick={() => setOpenId(c.id)} className="cursor-pointer hover:bg-slate-50">
                <td className="px-5 py-3 font-medium text-blue-600">{c.number}</td>
                <td className="px-5 py-3 text-slate-800">{c.payer}<span className="block text-xs text-slate-400">{c.payerType}</span></td>
                <td className="px-5 py-3 text-right text-slate-600">{c.lines.length}</td>
                <td className="px-5 py-3 text-right">{formatNaira(claimTotal(c))}</td>
                <td className="px-5 py-3 text-right text-slate-600">{formatNaira(c.receivedAmount)}</td>
                <td className="px-5 py-3 text-right font-medium">{formatNaira(claimOutstanding(c))}</td>
                <td className="px-5 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge[c.status]}`}>{c.status}</span></td>
                <td className="px-5 py-3 text-slate-500">{(c.status === "Submitted" || c.status === "Approved") && c.submittedOn ? `${daysSince(c.submittedOn)} days` : "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-400">{loading || loadError ? "Claims haven't loaded." : "No claims yet. Use New claim to bill an insurer for unpaid invoices."}</td></tr>}
          </tbody>
        </table>
      </div>

      {creating && <NewClaim groups={groups} onCreate={create} onClose={() => setCreating(false)} />}
      {open && <ClaimDetail key={`${open.id}-${open.status}-${open.receivedAmount}`} claim={open} canEdit={can("Billing", "edit")} onChange={update} onDelete={() => remove(open)} onPrint={() => setPrinting(open)} onClose={() => setOpenId(null)} />}
      {printing && <ClaimPrint claim={printing} onClose={() => setPrinting(null)} />}
    </div>
  );
}
