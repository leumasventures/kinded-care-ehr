import type { Drug } from "./pharmacy";

/** How a drug reads in a list: "Paracetamol 500mg Tablet". */
export const drugLabel = (d: Drug) => [d.name, d.strength, d.form].filter(Boolean).join(" ");

/** The pharmacy drug a doctor typed or picked, or undefined if it isn't on the pharmacy list. */
export function findDrug(drugs: Drug[], text: string): Drug | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  const exact = drugs.find((d) => drugLabel(d).toLowerCase() === t);
  if (exact) return exact;
  const byName = drugs.filter((d) => d.name.toLowerCase() === t);
  return byName.length === 1 ? byName[0] : undefined;
}