import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Download, Info } from "lucide-react";
import { reportsApi } from "../services/report";
import { billingApi } from "../services/billing";
import { usePriceList } from "../services/priceList";
import type { Invoice } from "../types/billing";
import { ApiError } from "../services/api";
import {
  balanceOf,
  calcTotals,
  formatDate,
  formatNaira,
  paidTotal,
  statusOf,
  todayISO,
} from "../types/billing";
import { PRESETS, downloadCsv, rangeForPreset, type Preset } from "../types/reports";

type Tab = "financial" | "clinical";

type Counts = Record<string, number>;
interface AdmissionsReport {
  admitted: number;
  discharged: number;
  averageStayDays: number | null;
  inHospitalNow: number;
  admittedByWard: { ward: string; admitted: number }[];
  outcomes: { outcome: string; patients: number }[];
}
interface AppointmentsReport {
  total: number;
  byStatus: Counts;
  byDoctor: { doctor: string; total: number; byStatus: Counts }[];
  byDay: { day: string; appointments: number }[];
}
interface LabReport {
  byStatus: Counts;
  byPriority: Counts;
  averageMinutes: { orderToResult: number | null; collectionToResult: number | null };
  ordersWithCriticalResult: number;
  topTests: { code: string; test: string; ordered: number }[];
}
interface PharmacyReport {
  dispensed: { drug: string; quantity: number; value: number }[];
  totalValue: number;
  lowStock: { drug: string; inStock: number; reorderLevel: number }[];
}
interface Clinical {
  admissions: AdmissionsReport;
  appointments: AppointmentsReport;
  lab: LabReport;
  pharmacy: PharmacyReport;
}

const fmtMins = (v: number | null) => (v == null ? "—" : v >= 60 ? `${Math.floor(v / 60)}h ${v % 60}m` : `${v} min`);

const inputClass =
  "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

function StatCard({ label, value, tone = "text-slate-800" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone}`}>{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <h2 className="border-b border-slate-200 px-5 py-4 font-semibold text-slate-800">{title}</h2>
      <div className="p-5">{children}</div>
    </section>
  );
}

function BarRow({ label, value, max, display }: { label: string; value: number; max: number; display: string }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between gap-3 text-sm">
        <span className="truncate text-slate-700">{label}</span>
        <span className="shrink-0 text-slate-500">{display}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100">
        <div className="h-2 rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Empty() {
  return <p className="py-4 text-center text-sm text-slate-400">No data for this period.</p>;
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
      <Info size={16} className="mt-0.5 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

export default function Reports() {
  const [apiNote, setApiNote] = useState("");
  const [apiReport, setApiReport] = useState<unknown>(null);
  const [tab, setTab] = useState<Tab>("financial");
  const [preset, setPreset] = useState<Preset>("30d");
  const [{ from, to }, setRange] = useState(() => rangeForPreset("30d"));
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const { items: priceItems } = usePriceList();

  useEffect(() => {
    let live = true;
    billingApi
      .list({ limit: 500 })
      .then((list) => live && setInvoices((list || []) as unknown as Invoice[]))
      .catch(() => live && setInvoices([]));
    reportsApi
      .revenue(from, to)
      .then((r) => {
        if (!live) return;
        setApiReport(r);
        setApiNote("");
      })
      .catch((e) => live && setApiNote(e instanceof ApiError ? e.message : "Could not load report from database."));
    return () => {
      live = false;
    };
  }, [from, to]);

  // ---------- Clinical (from the database) ----------
  const [clinical, setClinical] = useState<Clinical | null>(null);
  const [clinicalLoading, setClinicalLoading] = useState(false);
  const [clinicalError, setClinicalError] = useState("");
  useEffect(() => {
    if (tab !== "clinical") return;
    let live = true;
    setClinicalLoading(true);
    setClinicalError("");
    Promise.all([
      reportsApi.admissions(from, to),
      reportsApi.appointments(from, to),
      reportsApi.laboratory(from, to),
      reportsApi.pharmacy(from, to),
    ])
      .then(([admissions, appointments, lab, pharmacy]) => {
        if (!live) return;
        setClinical({
          admissions: admissions as AdmissionsReport,
          appointments: appointments as AppointmentsReport,
          lab: lab as LabReport,
          pharmacy: pharmacy as PharmacyReport,
        });
      })
      .catch((e) => live && setClinicalError(e instanceof ApiError ? e.message : "Could not load clinical activity."))
      .finally(() => live && setClinicalLoading(false));
    return () => {
      live = false;
    };
  }, [tab, from, to]);

  const choosePreset = (p: Exclude<Preset, "custom">) => {
    setPreset(p);
    setRange(rangeForPreset(p));
  };

  const changeDate = (key: "from" | "to", value: string) => {
    if (!value) return;
    setPreset("custom");
    setRange((r) => {
      const next = { ...r, [key]: value };
      // keep the range valid
      return next.from > next.to ? { from: value, to: value } : next;
    });
  };

  // ---------- Financial (from invoice records) ----------
  const financial = useMemo(() => {
    const priceCategory = new Map(priceItems.map((p) => [p.name.toLowerCase(), p.category as string]));

    const invoicesInRange = invoices.filter((i) => i.date >= from && i.date <= to);
    const payments = invoicesInRange
      .flatMap((i) => (i.payments || []).map((p) => ({ ...p, invoice: i })))
      .filter((p) => p.date >= from && p.date <= to);

    const billed = invoicesInRange.reduce((s, i) => s + calcTotals(i).total, 0);
    const collected = payments.reduce((s, p) => s + p.amount, 0);
    const outstanding = invoicesInRange.reduce((s, i) => s + balanceOf(i), 0);

    const byMethod = new Map<string, number>();
    payments.forEach((p) => byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount));

    const byCategory = new Map<string, number>();
    invoicesInRange.forEach((i) =>
      i.items.forEach((it) => {
        const cat = priceCategory.get(it.description.toLowerCase()) ?? "Other / custom items";
        byCategory.set(cat, (byCategory.get(cat) ?? 0) + it.qty * it.unitPrice);
      })
    );

    const byDay = new Map<string, number>();
    payments.forEach((p) => byDay.set(p.date, (byDay.get(p.date) ?? 0) + p.amount));

    const owing = invoicesInRange
      .filter((i) => balanceOf(i) > 0)
      .sort((a, b) => balanceOf(b) - balanceOf(a));

    const sortDesc = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);

    return {
      invoices: invoicesInRange,
      billed,
      collected,
      outstanding,
      methods: sortDesc(byMethod),
      categories: sortDesc(byCategory),
      days: [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      owing,
    };
  }, [from, to, invoices, priceItems]);

  const exportCsv = () => {
    const stamp = `${from}_to_${to}`;
    if (tab === "financial") {
      (async () => {
        try {
          const r = await reportsApi.revenue(from, to);
          setApiReport(r);
          setApiNote("Financial totals also refreshed from the database.");
        } catch (e) {
          setApiNote(e instanceof ApiError ? e.message : "Could not load report from database.");
        }
      })();
      downloadCsv(`financial-report_${stamp}.csv`, [
        ["Invoice", "Patient", "Date", "Due date", "Total (NGN)", "Paid (NGN)", "Balance (NGN)", "Status"],
        ...financial.invoices.map((i) => [
          i.number,
          i.patient,
          i.date,
          i.dueDate,
          calcTotals(i).total,
          paidTotal(i),
          balanceOf(i),
          statusOf(i),
        ]),
      ]);
    } else if (clinical) {
      const rows: (string | number)[][] = [["Section", "Item", "Value"]];
      const add = (s: string, i: string, v: string | number) => rows.push([s, i, v]);
      add("Appointments", "Total", clinical.appointments.total);
      Object.entries(clinical.appointments.byStatus).forEach(([k, v]) => add("Appointments by status", k, v));
      clinical.appointments.byDoctor.forEach((d) => add("Appointments by doctor", d.doctor, d.total));
      clinical.appointments.byDay.forEach((d) => add("Appointments by day", d.day, d.appointments));
      add("Admissions", "Admitted", clinical.admissions.admitted);
      add("Admissions", "Discharged", clinical.admissions.discharged);
      add("Admissions", "Average stay (days)", clinical.admissions.averageStayDays ?? "");
      add("Admissions", "In hospital now", clinical.admissions.inHospitalNow);
      clinical.admissions.admittedByWard.forEach((w) => add("Admitted by ward", w.ward, w.admitted));
      clinical.admissions.outcomes.forEach((o) => add("Discharge outcomes", o.outcome, o.patients));
      Object.entries(clinical.lab.byStatus).forEach(([k, v]) => add("Lab orders by status", k, v));
      add("Laboratory", "Orders with a critical result", clinical.lab.ordersWithCriticalResult);
      clinical.lab.topTests.forEach((t) => add("Top lab tests", t.test, t.ordered));
      clinical.pharmacy.dispensed.forEach((d) => add("Pharmacy dispensed (qty)", d.drug, d.quantity));
      add("Pharmacy", "Total dispensed value (NGN)", clinical.pharmacy.totalValue);
      clinical.pharmacy.lowStock.forEach((d) => add("Pharmacy low stock", d.drug, d.inStock));
      downloadCsv(`clinical-report_${stamp}.csv`, rows);
    }
  };

  const maxDay = Math.max(0, ...financial.days.map(([, v]) => v));
  const maxApptDay = Math.max(0, ...(clinical?.appointments.byDay ?? []).map((d) => d.appointments));
  const labOrders = clinical ? Object.values(clinical.lab.byStatus).reduce((s, v) => s + v, 0) : 0;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["financial", "Financial"],
              ["clinical", "Clinical activity"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium ${
                tab === id ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={exportCsv}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download size={16} /> Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => choosePreset(p.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                preset === p.id ? "bg-blue-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <input type="date" className={inputClass} value={from} max={todayISO()} onChange={(e) => changeDate("from", e.target.value)} aria-label="From date" />
          <span>to</span>
          <input type="date" className={inputClass} value={to} max={todayISO()} onChange={(e) => changeDate("to", e.target.value)} aria-label="To date" />
        </div>
      </div>

      {tab === "financial" ? (
        <>
          <Notice>
            Based on the invoice records in the app. Totals show invoices dated in the period; collections show payments
            received in the period.
          </Notice>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Billed" value={formatNaira(financial.billed)} />
            <StatCard label="Collected" value={formatNaira(financial.collected)} tone="text-emerald-600" />
            <StatCard label="Outstanding" value={formatNaira(financial.outstanding)} tone="text-amber-600" />
            <StatCard label="Invoices" value={String(financial.invoices.length)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Billed by service category">
              {financial.categories.length === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {financial.categories.map(([cat, amount]) => (
                    <BarRow key={cat} label={cat} value={amount} max={financial.categories[0][1]} display={formatNaira(amount)} />
                  ))}
                </div>
              )}
            </Section>

            <Section title="Collections by payment method">
              {financial.methods.length === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {financial.methods.map(([m, amount]) => (
                    <BarRow key={m} label={m} value={amount} max={financial.methods[0][1]} display={formatNaira(amount)} />
                  ))}
                </div>
              )}
            </Section>
          </div>

          <Section title="Daily collections">
            {financial.days.length === 0 ? (
              <Empty />
            ) : (
              <div className="space-y-3">
                {financial.days.map(([date, amount]) => (
                  <BarRow key={date} label={formatDate(date)} value={amount} max={maxDay} display={formatNaira(amount)} />
                ))}
              </div>
            )}
          </Section>

          <Section title="Outstanding balances">
            {financial.owing.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">No outstanding balances in this period.</p>
            ) : (
              <div className="-m-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Invoice</th>
                      <th className="px-5 py-3">Patient</th>
                      <th className="px-5 py-3">Due</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {financial.owing.map((i) => (
                      <tr key={i.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-blue-600">{i.number}</td>
                        <td className="px-5 py-3 text-slate-800">{i.patient}</td>
                        <td className="px-5 py-3 text-slate-600">{formatDate(i.dueDate)}</td>
                        <td className="px-5 py-3 text-slate-600">{statusOf(i)}</td>
                        <td className="px-5 py-3 text-right font-medium text-slate-800">{formatNaira(balanceOf(i))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </>
      ) : clinicalLoading ? (
        <p className="py-10 text-center text-sm text-slate-400">Loading clinical activity…</p>
      ) : clinicalError || !clinical ? (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {clinicalError || "Could not load clinical activity."}
        </div>
      ) : (
        <>
          <Notice>Live figures from the appointment, admission, laboratory and pharmacy records for this period.</Notice>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Appointments" value={clinical.appointments.total.toLocaleString()} />
            <StatCard label="Admissions" value={clinical.admissions.admitted.toLocaleString()} />
            <StatCard label="Discharges" value={clinical.admissions.discharged.toLocaleString()} />
            <StatCard label="Lab orders" value={labOrders.toLocaleString()} />
          </div>

          <Section title="Daily appointments">
            {clinical.appointments.byDay.length === 0 ? (
              <Empty />
            ) : (
              <>
                <div className="flex h-40 items-end gap-px">
                  {clinical.appointments.byDay.map((d) => (
                    <div
                      key={d.day}
                      title={`${formatDate(d.day)}: ${d.appointments} appointments`}
                      className="min-w-px flex-1 rounded-t bg-blue-500 hover:bg-blue-700"
                      style={{ height: `${maxApptDay ? Math.max(3, (d.appointments / maxApptDay) * 100) : 0}%` }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-xs text-slate-400">
                  <span>{formatDate(clinical.appointments.byDay[0].day)}</span>
                  <span>{formatDate(clinical.appointments.byDay[clinical.appointments.byDay.length - 1].day)}</span>
                </div>
              </>
            )}
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Appointments by status">
              {clinical.appointments.total === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {Object.entries(clinical.appointments.byStatus).map(([status, count]) => (
                    <BarRow key={status} label={status} value={count} max={clinical.appointments.total} display={String(count)} />
                  ))}
                  <p className="text-xs text-slate-500">
                    {clinical.appointments.total} booked ·{" "}
                    {Math.round(((clinical.appointments.byStatus["Cancelled"] ?? 0) / clinical.appointments.total) * 100)}% cancellation rate
                  </p>
                </div>
              )}
            </Section>

            <Section title="Appointments by doctor">
              {clinical.appointments.byDoctor.length === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {clinical.appointments.byDoctor.map((d) => (
                    <BarRow key={d.doctor} label={d.doctor} value={d.total} max={clinical.appointments.byDoctor[0].total} display={String(d.total)} />
                  ))}
                </div>
              )}
            </Section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Admissions">
              <dl className="mb-4 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs uppercase text-slate-400">In hospital now</dt>
                  <dd className="text-lg font-semibold text-slate-800">{clinical.admissions.inHospitalNow}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-400">Average stay</dt>
                  <dd className="text-lg font-semibold text-slate-800">
                    {clinical.admissions.averageStayDays == null ? "—" : `${clinical.admissions.averageStayDays} days`}
                  </dd>
                </div>
              </dl>
              {clinical.admissions.admittedByWard.length === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {clinical.admissions.admittedByWard.map((w) => (
                    <BarRow
                      key={w.ward}
                      label={w.ward}
                      value={w.admitted}
                      max={Math.max(...clinical.admissions.admittedByWard.map((x) => x.admitted))}
                      display={String(w.admitted)}
                    />
                  ))}
                </div>
              )}
            </Section>

            <Section title="Discharge outcomes">
              {clinical.admissions.outcomes.length === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {clinical.admissions.outcomes.map((o) => (
                    <BarRow key={o.outcome} label={o.outcome} value={o.patients} max={clinical.admissions.outcomes[0].patients} display={String(o.patients)} />
                  ))}
                </div>
              )}
            </Section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Laboratory">
              <dl className="mb-4 grid grid-cols-3 gap-4 text-sm">
                <div>
                  <dt className="text-xs uppercase text-slate-400">Order to result</dt>
                  <dd className="font-semibold text-slate-800">{fmtMins(clinical.lab.averageMinutes.orderToResult)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-400">Collection to result</dt>
                  <dd className="font-semibold text-slate-800">{fmtMins(clinical.lab.averageMinutes.collectionToResult)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase text-slate-400">Critical results</dt>
                  <dd className="font-semibold text-rose-600">{clinical.lab.ordersWithCriticalResult}</dd>
                </div>
              </dl>
              {labOrders === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {Object.entries(clinical.lab.byStatus).map(([status, count]) => (
                    <BarRow key={status} label={status} value={count} max={labOrders} display={String(count)} />
                  ))}
                </div>
              )}
            </Section>

            <Section title="Most ordered lab tests">
              {clinical.lab.topTests.length === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {clinical.lab.topTests.map((t) => (
                    <BarRow key={t.code} label={t.test} value={t.ordered} max={clinical.lab.topTests[0].ordered} display={String(t.ordered)} />
                  ))}
                </div>
              )}
            </Section>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title={`Pharmacy dispensed · ${formatNaira(clinical.pharmacy.totalValue)}`}>
              {clinical.pharmacy.dispensed.length === 0 ? (
                <Empty />
              ) : (
                <div className="space-y-4">
                  {clinical.pharmacy.dispensed.map((d) => (
                    <BarRow
                      key={d.drug}
                      label={d.drug}
                      value={d.quantity}
                      max={clinical.pharmacy.dispensed[0].quantity}
                      display={`${d.quantity} · ${formatNaira(d.value)}`}
                    />
                  ))}
                </div>
              )}
            </Section>

            <Section title="Low stock">
              {clinical.pharmacy.lowStock.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-400">Nothing is at or below its reorder level.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {clinical.pharmacy.lowStock.map((d) => (
                    <li key={d.drug} className="flex justify-between gap-3 py-2">
                      <span className="text-slate-700">{d.drug}</span>
                      <span className="text-amber-600">
                        {d.inStock} left (reorder at {d.reorderLevel})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </>
      )}
    </div>
  );
}