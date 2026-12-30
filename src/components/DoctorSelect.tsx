import { useDoctors } from "../hooks/useDoctors";

/** The doctor picker used on every form. Nothing is selected until the user chooses, so what is shown is what gets saved. */
export default function DoctorSelect({ value, onChange, className }: { value: string; onChange: (name: string) => void; className: string }) {
  const { names, loading, error } = useDoctors();
  // When editing, keep showing the saved doctor even if they have since left the directory.
  const options = value && !names.includes(value) ? [value, ...names] : names;
  return (
    <>
      <select className={className} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{loading ? "Loading doctors…" : error ? "Doctors could not be loaded" : options.length === 0 ? "No doctors registered" : "Choose a doctor…"}</option>
        {options.map((d) => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
      {!loading && !error && options.length === 0 && <span className="mt-1 block text-xs text-slate-500">Add doctors under the Doctors page first.</span>}
    </>
  );
}
