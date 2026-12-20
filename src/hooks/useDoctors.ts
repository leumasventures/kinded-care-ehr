import { useEffect, useState } from "react";
import { doctorsApi, type DoctorProfile } from "../services/doctors";

/** Loads real doctors from the hospital `doctors` table (required for appointments/admissions). */
export function useDoctors() {
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    doctorsApi
      .list()
      .then((list) => {
        if (alive) setDoctors(list);
      })
      .catch((e) => {
        if (alive) setError(e?.message || "Could not load doctors.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const names = doctors.map((d) => d.name).filter(Boolean);
  return { doctors, names, loading, error };
}
