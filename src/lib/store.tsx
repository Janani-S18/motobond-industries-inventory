import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "./api";
import { computeStock } from "./inventory";
import type { Product, ProductStock, Snapshot, Vendor } from "./types";

interface InventoryContextValue {
  data: Snapshot | null;
  loading: boolean;
  error: string | null;
  stock: ProductStock[];
  productById: Map<string, Product>;
  vendorById: Map<string, Vendor>;
  refresh: () => Promise<void>;
  /** Runs an API mutation and refreshes all inventory data immediately afterwards. */
  mutate: <T>(fn: () => Promise<T>) => Promise<T>;
}

const InventoryContext = createContext<InventoryContextValue | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const snapshot = await api.getSnapshot();
      setData(snapshot);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const mutate = useCallback(
    async <T,>(fn: () => Promise<T>) => {
      const result = await fn();
      await refresh();
      return result;
    },
    [refresh],
  );

  const value = useMemo<InventoryContextValue>(() => {
    const products = data?.products ?? [];
    return {
      data,
      loading,
      error,
      stock: computeStock(products, data?.rolls ?? []),
      productById: new Map(products.map((p) => [p.id, p])),
      vendorById: new Map((data?.vendors ?? []).map((v) => [v.id, v])),
      refresh,
      mutate,
    };
  }, [data, loading, error, refresh, mutate]);

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}

export function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) throw new Error("useInventory must be used inside InventoryProvider");
  return ctx;
}
