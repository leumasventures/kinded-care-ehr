# Kinded Care EHR — Persistence repair status

## Changes applied in this repair

- Connected hospital Settings reads and writes to the backend `/api/settings` endpoint.
- Corrected Billing API paths to the backend's `/api/billing/invoices` endpoints and connected invoice creation and payment recording to the database.
- Connected Doctors CRUD and status changes to the backend doctor directory; the page now reads appointments and admissions from their database APIs for doctor workload counts.
- Connected Admissions create, transfer and discharge actions to the backend endpoints. Corrected the admissions API wrapper to use `/admissions/wards` and `/admissions/:id/transfer`.
- Connected Duty Roster create, update and delete actions to the database API.
- Corrected the `/duty-roster` route/controller mismatch on the backend and aligned its controller with the `dutyroster.service.js` database service.
- Expanded the database-backed duty roster validator to accept the five shift types used by the frontend.
- Confirmed backend JavaScript syntax and frontend TypeScript/TSX syntax transpilation.

## Important: this is not yet a complete persistence migration

The uploaded project still contains modules that are explicitly browser-only or have no-op persistence functions. These must be migrated before the EHR can honestly be described as fully database-backed:

- Clinical notes, prescriptions and medication administrations (`src/types/records.ts`, `src/services/clinical.ts`, `PatientChart.tsx`, `PatientNotes.tsx`, `ConsultationNote.tsx`).
- Triage records (`src/types/triage.ts`, `TriageForm.tsx`).
- Patient documents (`src/types/documents.ts`, `DocumentForm.tsx`).
- Suppliers and stock receipts (`src/types/suppliers.ts`, `Deliveries.tsx`).
- Nursing tasks and medication-round administration records.
- Accounts/payroll UI flows; the backend currently has database support for account books and transactions, but the frontend components still contain local-only TODOs and payroll persistence is incomplete.
- Claims UI create/status/payment flows are not yet fully wired to the claims API.
- Admissions bed-day billing is not yet performed inside the backend discharge transaction; the old browser-side `addCharges` helper was not safe to treat as persistent billing.
- Laboratory UI status/result actions still contain local state updates and its frontend status vocabulary does not match the backend's `Ordered / Collected / Resulted / Cancelled` workflow.
- Pharmacy UI still contains local-only dispense, stock-receipt, recount and removal paths; it needs to be aligned with the backend's inventory and prescription workflows.
- The generic `src/services/store.ts` is deliberately a no-op and must not be treated as durable storage.

Do not treat this interim repair as approval to deploy the application for live clinical use. Remaining modules need database endpoints, UI integration, migration tests, and end-to-end verification first. No patient data was copied into the source archive or added to the database during this code repair.
