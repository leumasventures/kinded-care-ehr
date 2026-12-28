import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { emptyAccounts, type AccountsData, type Txn } from "../../types/accounts";
import { ledgerApi } from "../../services/ledger";
import { ApiError } from "../../services/api";

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Couldn't reach the server. Check your connection and try again.");

export function useLedger() {
  const { user, can: canPerm } = useAuth();
  const [data, setData] = useState<AccountsData>(emptyAccounts);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const [accounts, txns, employees, runs] = await Promise.all([ledgerApi.accounts(), ledgerApi.transactions(), ledgerApi.employees(), ledgerApi.runs()]);
      setData({ accounts, txns, employees, runs });
      setBalances(Object.fromEntries(accounts.map((a) => [a.id, a.balance])));
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Sends one change. The screen only shows it after the server has saved it. Returns the reason when it wasn't saved. */
  const save = async (action: () => Promise<unknown>): Promise<string | void> => {
    setPending((n) => n + 1);
    try {
      await action();
    } catch (e) {
      return message(e);
    } finally {
      await reload();
      setPending((n) => n - 1);
    }
  };

  const txns = useMemo<Txn[]>(() => [...data.txns].sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt - a.recordedAt), [data.txns]);
  const accountName = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? "—";

  return {
    data,
    save,
    busy: pending > 0,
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
  };
}

export type Ledger = ReturnType<typeof useLedger>;
