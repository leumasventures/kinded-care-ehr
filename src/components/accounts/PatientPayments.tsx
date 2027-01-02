import { useState } from "react";
import { ledgerApi } from "../../services/ledger";
import { formatDate, formatNaira } from "../../types/billing";
import { round2 } from "../../types/accounts";
import type { Ledger } from "./useLedger";

const METHODS = ["Cash", "Bank Transfer", "POS", "Cheque", "HMO / Insurance"];
const SHOWN = 10;

/** Money taken in Billing that hasn't reached the ledger, with what to do about it. Nothing shows when all is in. */
export function WaitingPayments({ ledger, onChooseAccounts }: { ledger: Ledger; onChooseAccounts: () => void }) {
  const { posting, save, can, busy } = ledger;
  const [showAll, setShowAll] = useState(false);
  const waiting = posting.waiting;
  if (!waiting.length) return null;

  const ready = waiting.filter((p) => !p.problem);
  const total = round2(waiting.reduce((s, p) => s + p.amount, 0));

  const run = async (action: () => Promise<unknown>) => {
    const err = await save(action);
    if (err) window.alert(`Not saved. ${err}`);
  };
  const add = (ids: number[]) => void run(() => ledgerApi.postPayments(ids));
  const mark = (ids: number[], what: string) => {
    if (window.confirm(`Mark ${what} as already entered in Accounts? It will not be added again.`)) void run(() => ledgerApi.markPayments(ids));
  };

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="font-semibold text-slate-800">Patient payments not yet in Accounts</h2>
          <p className="text-sm text-slate-600">{waiting.length} payment{waiting.length === 1 ? "" : "s"}, {formatNaira(total)}. Balances and income don't include them.</p>
        </div>
        <div className="flex gap-2">
          {waiting.some((p) => p.problem) && (
            <button onClick={onChooseAccounts} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Choose accounts</button>
          )}
          {can.create && ready.length > 0 && (
            <button disabled={busy} onClick={() => add(ready.map((p) => p.paymentId))} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">Add {ready.length} to Accounts</button>
          )}
        </div>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-amber-200 bg-white">
        {(showAll ? waiting : waiting.slice(0, SHOWN)).map((p) => (
          <li key={p.paymentId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-sm">
            <div>
              <p className="text-slate-800">{p.invoice} · {p.patient}</p>
              <p className="text-xs text-slate-500">{formatDate(p.date)} · {p.method}{p.reference && ` · ${p.reference}`}{p.problem && <span className="text-amber-700"> · {p.problem}</span>}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-medium text-slate-800">{formatNaira(p.amount)}</span>
              {can.edit && (
                <button disabled={busy} onClick={() => mark([p.paymentId], `the ${formatNaira(p.amount)} on ${p.invoice}`)} className="text-xs text-blue-700 hover:underline">Already entered</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {waiting.length > SHOWN && (
        <button onClick={() => setShowAll((v) => !v)} className="w-full border-t border-slate-100 bg-white px-5 py-2 text-sm text-blue-700 hover:underline">{showAll ? "Show fewer" : `Show all ${waiting.length}`}</button>
      )}
    </section>
  );
}

/** Which money account each way of paying goes into. */
export function BillingAccounts({ ledger }: { ledger: Ledger }) {
  const { posting, data, save, can, busy } = ledger;

  const choose = async (method: string, accountId: string) => {
    const err = await save(() => ledgerApi.chooseBillingAccounts({ [method]: accountId }));
    if (err) window.alert(`Not saved. ${err}`);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="font-semibold text-slate-800">Where patient payments go</h2>
        <p className="text-sm text-slate-500">A payment taken in Billing is added to the account chosen here. A method left blank waits until you add it.</p>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
        {METHODS.map((m) => (
          <label key={m} className="block text-sm">
            <span className="mb-1 block text-slate-600">{m}</span>
            <select
              value={posting.map[m] ?? ""}
              disabled={!can.edit || busy}
              onChange={(e) => void choose(m, e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60"
            >
              <option value="">Not chosen</option>
              {data.accounts.filter((a) => a.active || a.id === posting.map[m]).map((a) => (
                <option key={a.id} value={a.id}>{a.name}{a.active ? "" : " (inactive)"}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {data.accounts.length === 0 && <p className="px-5 pb-4 text-sm text-slate-500">Register an account above first.</p>}
    </section>
  );
}
