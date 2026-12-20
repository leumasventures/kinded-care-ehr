import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { diffById, logAudit } from "../../services/audit";
import { formatNaira } from "../../types/billing";
import {
  balanceOfAccount,
  billingTxns,
  emptyAccounts,
  type AccountsData,
  type MoneyAccount,
  type Txn,
} from "../../types/accounts";
import { ledgerApi, type AccountBook, type LedgerTxn } from "../../services/ledger";
import { ApiError } from "../../services/api";

function bookToAccount(b: AccountBook): MoneyAccount {
  return {
    id: b.id,
    name: b.name,
    kind: ((b.kind as MoneyAccount["kind"]) || "Cash") as MoneyAccount["kind"],
    bankName: "",
    accountNumber: "",
    opening: Number(b.opening) || 0,
    openingDate: new Date().toISOString().slice(0, 10),
    active: b.active !== false,
  };
}

function txnFromApi(t: LedgerTxn, by = "System"): Txn {
  return {
    id: t.id,
    date: t.date,
    type: (t.type === "Payroll" ? "Expense" : t.type) as Txn["type"],
    category: t.category || "",
    description: t.memo || "",
    party: "",
    reference: t.reference || "",
    amount: Number(t.amount) || 0,
    accountId: t.bookId,
    source: "manual",
    recordedBy: by,
    recordedAt: Date.now(),
    voided: t.voided ? { at: Date.now(), by, reason: "voided" } : undefined,
  };
}

export function useLedger() {
  const { user, can: canPerm } = useAuth();
  const [data, setData] = useState<AccountsData>(emptyAccounts);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [books, transactions] = await Promise.all([
        ledgerApi.books(),
        ledgerApi.transactions({ limit: 500 }),
      ]);
      setData({
        accounts: books.map(bookToAccount),
        txns: transactions.map((t) => txnFromApi(t, user?.name ?? "System")),
        employees: [],
        runs: [],
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load accounts from the database.");
    } finally {
      setLoading(false);
    }
  }, [user?.name]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const audit = (prev: AccountsData, next: AccountsData) => {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const t = diffById(prev.txns, next.txns, same);
    t.created.forEach((x) =>
      logAudit({
        action: x.source === "payroll" ? "Payment" : "Create",
        module: "Accounts",
        summary: `${x.source === "payroll" ? "Paid salaries: " : `Recorded ${x.type.toLowerCase()}: `}${formatNaira(x.amount)} ${x.category.toLowerCase()}`,
        detail: `${x.description}${x.party ? `\nParty: ${x.party}` : ""}${x.reference ? `\nReference: ${x.reference}` : ""}`,
      })
    );
    t.updated.forEach((x) => {
      if (x.voided)
        logAudit({
          action: "Void",
          module: "Accounts",
          summary: `Voided ${x.type.toLowerCase()} of ${formatNaira(x.amount)} (${x.description})`,
          detail: `Reason: ${x.voided.reason}`,
        });
    });
    const a = diffById(prev.accounts, next.accounts, same);
    a.created.forEach((x) =>
      logAudit({
        action: "Create",
        module: "Accounts",
        summary: `Registered account ${x.name}`,
        detail: `Opening balance ${formatNaira(x.opening)}`,
      })
    );
  };

  const commit = (next: AccountsData) => {
    const prev = data;
    audit(prev, next);
    setData(next);
    void (async () => {
      try {
        for (const a of next.accounts) {
          if (!prev.accounts.some((x) => x.id === a.id)) {
            await ledgerApi.addBook({ name: a.name, kind: a.kind, opening: a.opening });
          }
        }
        for (const t of next.txns) {
          if (!prev.txns.some((x) => x.id === t.id) && t.source === "manual" && !String(t.id).startsWith("bill-")) {
            await ledgerApi.addTxn({
              bookId: t.accountId,
              date: t.date,
              type: t.type as "Income" | "Expense" | "Transfer",
              category: t.category,
              amount: t.amount,
              memo: t.description,
              reference: t.reference,
            });
          }
        }
        for (const t of next.txns) {
          const old = prev.txns.find((x) => x.id === t.id);
          if (t.voided && old && !old.voided) {
            await ledgerApi.voidTxn(t.id);
          }
        }
        await reload();
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Could not save accounts to the database.");
      }
    })();
  };

  const txns = useMemo<Txn[]>(
    () =>
      [...billingTxns(), ...data.txns].sort(
        (a, b) => b.date.localeCompare(a.date) || b.recordedAt - a.recordedAt
      ),
    [data.txns]
  );
  const balances = useMemo(
    () => Object.fromEntries(data.accounts.map((a) => [a.id, balanceOfAccount(a, txns)])),
    [data.accounts, txns]
  );
  const accountName = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? "—";

  return {
    data,
    setData,
    commit,
    txns,
    balances,
    accountName,
    me: user?.name ?? "Unknown user",
    can: {
      create: canPerm("Accounts", "create"),
      edit: canPerm("Accounts", "edit"),
      remove: canPerm("Accounts", "delete"),
    },
    loading,
    error,
    reload,
  };
}

export type Ledger = ReturnType<typeof useLedger>;
