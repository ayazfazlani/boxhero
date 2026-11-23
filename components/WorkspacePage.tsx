"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type User = {
  id: number; name: string; email: string; current_team_id: number | null;
  roles: string[]; permissions: string[]; team_ids: number[];
};
type Item = {
  id: number; team_id: number | null; sku: string; name: string; brand: string | null;
  type: string | null; image: string | null; cost: number; price: number; quantity: number;
};
type Transaction = {
  id: number; item_name: string; sku: string | null; type: string; quantity: number;
  unit_price: number; total_price: number; date: string; user_id: number | null;
};
type Analytics = {
  id: number; item_id: number; item_name: string; current_quantity: number; inventory_assets: number; average_quantity: number;
  total_stock_in: number; total_stock_out: number; avg_daily_stock_in: number;
  avg_daily_stock_out: number; turnover_ratio: number; stock_out_days_estimate: number; created_at: string;
};
type AnalyticsFormula = "sum" | "average" | "minimum" | "maximum" | "count";

const analyticsColumns: { key: keyof Analytics; label: string; format: "number" | "money" | "decimal" | "ratio" }[] = [
  { key: "current_quantity", label: "Current Qty", format: "number" },
  { key: "inventory_assets", label: "Inventory Assets", format: "money" },
  { key: "average_quantity", label: "Avg Quantity", format: "decimal" },
  { key: "turnover_ratio", label: "Turnover Ratio", format: "ratio" },
  { key: "stock_out_days_estimate", label: "Stock Out Days", format: "number" },
  { key: "total_stock_in", label: "Total In", format: "number" },
  { key: "total_stock_out", label: "Total Out", format: "number" },
  { key: "avg_daily_stock_in", label: "Avg Daily In", format: "decimal" },
  { key: "avg_daily_stock_out", label: "Avg Daily Out", format: "decimal" },
];

const analyticsFormulaOptions: { value: AnalyticsFormula; label: string }[] = [
  { value: "sum", label: "Sum" },
  { value: "average", label: "Average" },
  { value: "minimum", label: "Minimum" },
  { value: "maximum", label: "Maximum" },
  { value: "count", label: "Count" },
];
type Team = { id: number; name: string; description: string | null; owner_id: number; owner_name: string | null; member_count: number };
type UserRow = User & { teams: Team[]; created_at: string };
type Role = { name: string };
type Notice = { kind: "success" | "error"; message: string };
type ApiResult<T> = T & { error?: string; message?: string };

const iconByPath: Record<string, string> = {
  dashboard: "Reports - Dashboard", items: "Items", "stock-in": "Stock In", "stock-out": "Stock Out",
  adjust: "Adjust", transactions: "Transactions", analytics: "Analytics",
  summary: "Summary", admin: "Team Management", user: "User Management",
};

async function api<T>(url: string, method = "GET", data?: unknown): Promise<ApiResult<T>> {
  const response = await fetch(url, {
    method,
    headers: data === undefined ? undefined : { "content-type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: "no-store",
  });
  const result = await response.json() as ApiResult<T>;
  if (!response.ok) throw new Error(result.error || "The request failed.");
  return result;
}

function money(value: number | null | undefined) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" }).format(Number(value || 0));
}

function dateLabel(value: string) {
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function formatRecentDate(value: string) {
  if (!value) return "—";
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const isYesterday =
    date.getDate() === now.getDate() - 1 &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const timeStr = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (isToday) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;
  return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${timeStr}`;
}

function isDateToday(value: string) {
  if (!value) return false;
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()
  );
}

function calculateAnalyticsFormula(values: number[], formula: AnalyticsFormula) {
  if (!values.length) return 0;
  switch (formula) {
    case "sum": return values.reduce((total, value) => total + value, 0);
    case "average": return values.reduce((total, value) => total + value, 0) / values.length;
    case "minimum": return Math.min(...values);
    case "maximum": return Math.max(...values);
    case "count": return values.length;
  }
}

function formatAnalyticsValue(value: number, format: "number" | "money" | "decimal" | "ratio") {
  if (format === "money") return money(value);
  if (format === "ratio") return `${value.toFixed(2)}×`;
  if (format === "decimal") return value.toFixed(2);
  return value.toLocaleString();
}

export function WorkspacePage({ path, user }: { path: string[]; user: User }) {
  const section = path[0] || "dashboard";
  const heading = iconByPath[section] || (section === "roles" ? "Role management" : "Workspace");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const loadSequence = useRef(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const prevSectionRef = useRef(section);
  const isInitialLoadRef = useRef(true);

  useEffect(() => {
    if (search !== debouncedSearch) {
      setSearching(true);
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 280);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [analytics, setAnalytics] = useState<Analytics[]>([]);
  const [selectedAnalyticsFormulas, setSelectedAnalyticsFormulas] = useState<Record<string, AnalyticsFormula>>({});
  const [reports, setReports] = useState<Analytics[]>([]);
  const [totals, setTotals] = useState({ stockIn: 0, stockOut: 0, inventory: 0, assets: 0 });
  const [summary, setSummary] = useState({ totalInventory: 0, stockIn: 0, stockOut: 0, inventoryAssets: 0 });
  const [lowStock, setLowStock] = useState<Item[]>([]);
  const [inventory, setInventory] = useState<{ name: string; quantity: number }[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [teams, setTeams] = useState<Team[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [targetUser, setTargetUser] = useState<UserRow | null>(null);
  const [modal, setModal] = useState<"item" | "import" | "detail" | "transaction" | null>(null);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [stockHistoryFilter, setStockHistoryFilter] = useState<"today" | "all">("today");

  const todayTransactions = useMemo(
    () => transactions.filter((t) => isDateToday(t.date)),
    [transactions]
  );

  const displayedStockTransactions = useMemo(() => {
    if (stockHistoryFilter === "today") {
      return todayTransactions;
    }
    return transactions;
  }, [stockHistoryFilter, todayTransactions, transactions]);

  const todayTotalQty = useMemo(
    () => todayTransactions.reduce((sum, t) => sum + Number(t.quantity || 0), 0),
    [todayTransactions]
  );

  const selectedItemList = useMemo(() => {
    return Object.entries(selected)
      .map(([idStr, qty]) => {
        const id = Number(idStr);
        const item = items.find((i) => i.id === id);
        return item ? { ...item, selectedQty: qty } : null;
      })
      .filter((entry): entry is Item & { selectedQty: number } => entry !== null);
  }, [items, selected]);

  const totalSelectedUnits = useMemo(() => {
    return selectedItemList.reduce((sum, item) => sum + item.selectedQty, 0);
  }, [selectedItemList]);

  const canDo = (permission: string) => user.roles.includes("super admin") || user.permissions.includes(permission);
  const isSuperAdmin = user.roles.includes("super admin");
  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (start) params.set("from", start);
    if (end) params.set("to", end);
    if (inStockOnly) params.set("inStock", "true");
    return params.toString();
  }, [debouncedSearch, start, end, inStockOnly]);

  const load = useCallback(async (requestId = ++loadSequence.current) => {
    const isSectionChange = prevSectionRef.current !== section || isInitialLoadRef.current;
    if (isSectionChange) {
      setLoading(true);
      prevSectionRef.current = section;
      isInitialLoadRef.current = false;
    }
    try {
      if (section === "dashboard") {
        const data = await api<{ summary: typeof summary; lowStock: Item[]; recent: Transaction[]; inventory: { name: string; quantity: number }[] }>("/api/dashboard");
        if (requestId !== loadSequence.current) return;
        setSummary(data.summary);
        setLowStock(data.lowStock);
        setRecent(data.recent);
        setInventory(data.inventory);
      } else if (section === "items" || section === "stock-in" || section === "stock-out" || section === "adjust") {
        const [itemData, transactionData] = await Promise.all([
          api<{ items: Item[] }>(`/api/items?${section === "items" ? query : new URLSearchParams({ search: debouncedSearch }).toString()}`),
          section === "stock-in" || section === "stock-out"
            ? api<{ transactions: Transaction[] }>(`/api/transactions?type=${encodeURIComponent(section === "stock-in" ? "stock in" : "stock out")}&${new URLSearchParams({ from: start, to: end }).toString()}`)
            : Promise.resolve({ transactions: [] as Transaction[] }),
        ]);
        if (requestId !== loadSequence.current) return;
        setItems(itemData.items);
        if (section === "items") {
          setSelectedItem((current) => itemData.items.find((item) => item.id === current?.id) ?? itemData.items[0] ?? null);
        }
        setTransactions(transactionData.transactions);
      } else if (section === "transactions") {
        const data = await api<{ transactions: Transaction[] }>(`/api/transactions?${query}`);
        if (requestId !== loadSequence.current) return;
        setTransactions(data.transactions);
        setSelectedTransaction((current) => data.transactions.find((row) => row.id === current?.id) ?? data.transactions[0] ?? null);
      } else if (section === "analytics") {
        const data = await api<{ analytics: Analytics[] }>(`/api/analytics?${query}`);
        if (requestId !== loadSequence.current) return;
        setAnalytics(data.analytics);
      } else if (section === "summary") {
        const data = await api<{ reports: Analytics[]; totals: typeof totals }>(`/api/reports/summary?${query}`);
        if (requestId !== loadSequence.current) return;
        setReports(data.reports);
        setTotals(data.totals);
      } else if (section === "admin") {
        const data = await api<{ teams: Team[] }>("/api/teams");
        if (requestId !== loadSequence.current) return;
        setTeams(data.teams);
        if (isSuperAdmin) {
          const usersData = await api<{ users: UserRow[] }>("/api/users");
          if (requestId !== loadSequence.current) return;
          setUsers(usersData.users);
        }
      } else if (section === "user") {
        const [data, teamData] = await Promise.all([
          api<{ users: UserRow[]; roles: Role[] }>("/api/users"),
          api<{ teams: Team[] }>("/api/teams"),
        ]);
        if (requestId !== loadSequence.current) return;
        setUsers(data.users);
        setRoles(data.roles);
        setTeams(teamData.teams);
      } else if (section === "roles" && path[1]) {
        const data = await api<{ user: UserRow; roles: Role[] }>(`/api/roles/${path[1]}`);
        if (requestId !== loadSequence.current) return;
        setTargetUser(data.user);
        setRoles(data.roles);
      }
    } catch (error) {
      if (requestId === loadSequence.current) {
        setNotice({ kind: "error", message: error instanceof Error ? error.message : "Could not load this page." });
      }
    } finally {
      if (requestId === loadSequence.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  }, [section, path, query, debouncedSearch, start, end, isSuperAdmin]);

  useEffect(() => {
    const requestId = ++loadSequence.current;
    void load(requestId);
  }, [load]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice({ kind: "success", message });
      await load();
    } catch (error) {
      setNotice({ kind: "error", message: error instanceof Error ? error.message : "The request failed." });
    } finally {
      setBusy(false);
    }
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const file = values.image as File;
    let image: string | null | undefined;
    if (file?.size) {
      if (file.size > 2 * 1024 * 1024) {
        setNotice({ kind: "error", message: "Image must be under 2 MB." });
        return;
      }
      image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read the image."));
        reader.readAsDataURL(file);
      });
    }
    const payload = {
      ...values, image,
      cost: Number(values.cost || 0), price: Number(values.price || 0), quantity: Number(values.quantity || 0),
    };
    await run(async () => {
      await api(editingItem ? `/api/items/${editingItem.id}` : "/api/items", editingItem ? "PATCH" : "POST", payload);
      setModal(null);
      setEditingItem(null);
    }, editingItem ? "Item updated." : "Item created.");
  }

  async function submitStock(direction: "in" | "out") {
    const stockItems = Object.entries(selected)
      .filter(([, quantity]) => quantity > 0)
      .map(([itemId, quantity]) => ({ item_id: Number(itemId), quantity }));
    if (!stockItems.length) {
      setNotice({ kind: "error", message: "Select one or more items and enter a quantity." });
      return;
    }
    await run(async () => {
      await api(`/api/stock/${direction}`, "POST", { items: stockItems });
      setSelected({});
    }, direction === "in" ? "Stock received successfully." : "Stock issued successfully.");
  }

  const hasFilters =
    section === "items" ||
    section === "stock-in" ||
    section === "stock-out" ||
    section === "adjust" ||
    section === "transactions" ||
    section === "analytics" ||
    section === "summary";

  const filters = (
    <div className="toolbar">
      <label className="search-field">
        <span>{searching ? "⏳" : "⌕"}</span>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by item, SKU, or type…"
        />
        {search && (
          <button
            type="button"
            className="search-clear-btn"
            onClick={() => setSearch("")}
            title="Clear search"
          >
            ×
          </button>
        )}
      </label>
      {(section === "transactions" || section === "analytics" || section === "summary" || section === "stock-in" || section === "stock-out" || section === "adjust") && (
        <div className="date-filter"><input aria-label="Start date" type="date" value={start} onChange={(e) => setStart(e.target.value)} /><span>to</span><input aria-label="End date" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
      )}
      {section === "items" && <button className={`button ${inStockOnly ? "secondary active-filter" : "secondary"}`} onClick={() => setInStockOnly(!inStockOnly)}>In stock only {inStockOnly ? "✓" : ""}</button>}
      {(section === "transactions" || section === "analytics" || section === "summary") && (
        <a className="button secondary" href={`/api/exports/${section}?${query}`}>Export Excel</a>
      )}
    </div>
  );

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">{section === "dashboard" ? "YOUR BUSINESS AT A GLANCE" : "INVENTORY MANAGEMENT"}</p><h1>{heading}</h1></div>
        <div className="heading-actions">
          {(section === "items" && canDo("create items")) && <>
            <button className="button secondary" onClick={() => setModal("import")}>Import spreadsheet</button>
            <button className="button primary" onClick={() => { setEditingItem(null); setModal("item"); }}>+ Add item</button>
          </>}
          {section === "adjust" && canDo("create items") && <button className="button primary" onClick={() => { setEditingItem(null); setModal("item"); }}>+ New item</button>}
          {(section === "stock-in" || section === "stock-out") && <button className="button secondary" onClick={() => void load()}>↻ Refresh</button>}
          {section === "stock-in" && canDo("create items") && <button className="button primary" onClick={() => { setEditingItem(null); setModal("item"); }}>+ New item</button>}
        </div>
      </div>
      {notice && <div className={`notice ${notice.kind}`} role="status">{notice.message}<button onClick={() => setNotice(null)} aria-label="Dismiss">×</button></div>}

      {hasFilters && filters}

      {loading ? <PageLoading /> : <>
      {section === "dashboard" && (
        <>
          <DashboardView summary={summary} lowStock={lowStock} recent={recent} />
          <section className="content-card inventory-chart">
            <div className="table-heading"><div><strong>Inventory by item</strong><span>Current quantities across your workspace</span></div></div>
            <div className="bar-list">{inventory.slice().sort((a, b) => b.quantity - a.quantity).slice(0, 7).map((entry) => {
              const max = Math.max(1, ...inventory.map((item) => item.quantity));
              return <div className="bar-row" key={entry.name}><span>{entry.name}</span><div className="bar-track"><i style={{ width: `${Math.max(3, entry.quantity / max * 100)}%` }} /></div><strong>{entry.quantity}</strong></div>;
            })}{!inventory.length && <EmptyState title="No inventory to chart" description="Add items to see quantity distribution." />}</div>
          </section>
        </>
      )}
      {section === "items" && (
        <>
          <div className="item-browser">
            <section className="content-card">
              <div className="table-heading"><div><strong>Item List</strong></div></div>
              <div className="item-browser-list">
                {items.map((item) => <button type="button" key={item.id} onClick={() => setSelectedItem(item)} className={`item-browser-row ${selectedItem?.id === item.id ? "selected" : ""}`}>
                  {item.image ? <img src={item.image.startsWith("/") ? item.image : `/storage/${item.image}`} alt="" /> : <span className="item-placeholder">{item.name.slice(0, 1)}</span>}
                  <span><strong>{item.name}</strong><small>SKU: {item.sku}</small><small>Brand: {item.brand || "—"}</small><small>Quantity: <b className={item.quantity > 0 ? "positive" : "danger-text"}>{item.quantity}</b></small></span>
                </button>)}
                {!items.length && <EmptyState title="No items found matching your criteria" description="Add an item or change the filters." />}
              </div>
            </section>
            <section className="content-card">
              <div className="table-heading"><div><strong>Item Details</strong></div></div>
              {selectedItem ? <div className="item-browser-detail">
                {selectedItem.image && <img className="detail-image" src={selectedItem.image.startsWith("/") ? selectedItem.image : `/storage/${selectedItem.image}`} alt={selectedItem.name} />}
                <dl><dt>Name</dt><dd>{selectedItem.name}</dd><dt>SKU</dt><dd>{selectedItem.sku}</dd><dt>Brand</dt><dd>{selectedItem.brand || "—"}</dd><dt>Type</dt><dd>{selectedItem.type || "—"}</dd><dt>Cost</dt><dd>{money(selectedItem.cost)}</dd><dt>Price</dt><dd>{money(selectedItem.price)}</dd><dt>Quantity</dt><dd>{selectedItem.quantity}</dd><dt>Inventory value</dt><dd>{money(selectedItem.quantity * selectedItem.cost)}</dd></dl>
                {canDo("edit items") && <div className="modal-actions"><button className="button primary" onClick={() => { setEditingItem(selectedItem); setModal("item"); }}>Edit / adjust</button></div>}
              </div> : <EmptyState title="Select an item" description="Choose an item from the list to view details." />}
            </section>
          </div>
        </>
      )}
      {(section === "stock-in" || section === "stock-out") && (
        <>
          <div className="split-grid">
          <section className="content-card stock-operation-card">
            <div className="table-heading">
              <div>
                <strong>{section === "stock-in" ? "Receive stock" : "Issue stock"}</strong>
                <span>Choose items and quantities</span>
              </div>
              {selectedItemList.length > 0 && canDo("manage stock") && (
                <button
                  type="button"
                  className={`button ${section === "stock-in" ? "primary" : "danger"}`}
                  disabled={busy}
                  onClick={() => void submitStock(section === "stock-in" ? "in" : "out")}
                >
                  {busy
                    ? "Processing…"
                    : `${section === "stock-in" ? "Receive" : "Issue"} ${selectedItemList.length} item${selectedItemList.length > 1 ? "s" : ""} (${totalSelectedUnits} units)`}
                </button>
              )}
            </div>

            {selectedItemList.length > 0 && (
              <div className="selected-items-tray">
                <div className="selected-items-header">
                  <span>Selected for {section === "stock-in" ? "Stock In" : "Stock Out"} ({selectedItemList.length})</span>
                  <button
                    type="button"
                    className="text-button danger-text"
                    onClick={() => setSelected({})}
                    title="Clear all selected"
                  >
                    Clear selection
                  </button>
                </div>
                <div className="selected-items-chips">
                  {selectedItemList.map((item) => (
                    <div className="selected-item-chip" key={item.id}>
                      <div className="selected-item-info">
                        <strong>{item.name}</strong>
                        <small>{item.sku} · Available {item.quantity}</small>
                      </div>
                      <div className="selected-item-controls">
                        <label>
                          <span>Qty:</span>
                          <input
                            type="number"
                            min="1"
                            max={section === "stock-out" ? item.quantity : undefined}
                            value={item.selectedQty}
                            onChange={(e) =>
                              setSelected({
                                ...selected,
                                [item.id]: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                          />
                        </label>
                        <button
                          type="button"
                          className="chip-remove-button"
                          onClick={() =>
                            setSelected((prev) => {
                              const next = { ...prev };
                              delete next[item.id];
                              return next;
                            })
                          }
                          title="Remove item"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="catalog-subheading">
              <span>All Items {items.length ? `(${items.length})` : ""}</span>
            </div>

            <div className="stock-item-list">
              {items.map((item) => {
                const isSelected = selected[item.id] !== undefined;
                return (
                  <label className={`stock-option ${isSelected ? "selected-row" : ""}`} key={item.id}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() =>
                        setSelected((value) => {
                          const next = { ...value };
                          if (next[item.id] !== undefined) delete next[item.id];
                          else next[item.id] = 1;
                          return next;
                        })
                      }
                    />
                    {item.image ? (
                      <img
                        className="stock-option-image"
                        src={item.image.startsWith("/") ? item.image : `/storage/${item.image}`}
                        alt=""
                      />
                    ) : (
                      <span className="stock-option-image stock-option-placeholder" aria-hidden="true">
                        {item.name.slice(0, 1)}
                      </span>
                    )}
                    <span className="stock-option-name">
                      <strong>{item.name}</strong>
                      <small>{item.sku} · Available {item.quantity}</small>
                    </span>
                    <input
                      aria-label={`Quantity for ${item.name}`}
                      type="number"
                      min="1"
                      max={section === "stock-out" ? item.quantity : undefined}
                      disabled={!isSelected}
                      value={selected[item.id] ?? 1}
                      onChange={(e) =>
                        setSelected({ ...selected, [item.id]: Math.max(1, Number(e.target.value) || 1) })
                      }
                    />
                  </label>
                );
              })}
              {!items.length && <EmptyState title="No matching items" description="Try a different search." />}
            </div>
            <div className="card-footer">
              <span>
                {canDo("manage stock")
                  ? `${selectedItemList.length} items selected (${totalSelectedUnits} units)`
                  : "View-only access"}
              </span>
              {canDo("manage stock") && (
                <button
                  className={`button ${section === "stock-in" ? "primary" : "danger"}`}
                  disabled={busy || !selectedItemList.length}
                  onClick={() => void submitStock(section === "stock-in" ? "in" : "out")}
                >
                  {busy ? "Processing…" : section === "stock-in" ? "Receive stock" : "Issue stock"}
                </button>
              )}
            </div>
          </section>
          <section className="content-card stock-history-card">
            <div className="table-heading">
              <div>
                <strong>{section === "stock-in" ? "Stock-in history" : "Stock-out history"}</strong>
                <span>
                  {stockHistoryFilter === "today"
                    ? `Showing today's activity (${displayedStockTransactions.length})`
                    : `Showing all activity (${displayedStockTransactions.length})`}
                </span>
              </div>
              <div className="filter-pill-group">
                <button
                  type="button"
                  className={`pill-button ${stockHistoryFilter === "today" ? "active" : ""}`}
                  onClick={() => setStockHistoryFilter("today")}
                >
                  Today ({todayTransactions.length})
                </button>
                <button
                  type="button"
                  className={`pill-button ${stockHistoryFilter === "all" ? "active" : ""}`}
                  onClick={() => setStockHistoryFilter("all")}
                >
                  All ({transactions.length})
                </button>
              </div>
            </div>
            {todayTotalQty > 0 && (
              <div className="today-summary-bar">
                <span>Today's Total:</span>
                <strong className={section === "stock-in" ? "positive" : "negative"}>
                  {section === "stock-in" ? "+" : "−"}{todayTotalQty} units
                </strong>
              </div>
            )}
            <div className="compact-list stock-history-list">
              {displayedStockTransactions.map((transaction) => (
                <div className="compact-row" key={transaction.id}>
                  <span className="activity-icon">{section === "stock-in" ? "↗" : "↙"}</span>
                  <div>
                    <strong>{transaction.item_name}</strong>
                    <small>{formatRecentDate(transaction.date)}</small>
                  </div>
                  <b className={section === "stock-in" ? "positive" : "negative"}>
                    {section === "stock-in" ? "+" : "−"}{transaction.quantity}
                  </b>
                </div>
              ))}
              {!displayedStockTransactions.length && (
                <EmptyState
                  title={stockHistoryFilter === "today" ? "No transactions today" : "No transactions found"}
                  description={
                    stockHistoryFilter === "today"
                      ? "Switch to 'All' to view previous activity, or record stock movement above."
                      : "Use the date filter above to view history."
                  }
                />
              )}
            </div>
          </section>
          </div>
        </>
      )}
      {section === "adjust" && (
        <>
          <div className="content-card">
            <div className="table-heading"><div><strong>Adjust inventory</strong><span>Update item details or correct quantities</span></div></div>
            <div className="table-wrap"><table><thead><tr><th>Item</th><th>SKU</th><th>On hand</th><th>Cost</th><th>Sell price</th><th>Actions</th></tr></thead><tbody>
              {items.map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td className="mono">{item.sku}</td><td>{item.quantity}</td><td>{money(item.cost)}</td><td>{money(item.price)}</td><td className="row-actions">
                <button className="text-button" onClick={() => { setEditingItem(item); setModal("item"); }}>Edit / adjust</button>
                {canDo("delete items") && <button className="text-button danger-text" onClick={() => { if (window.confirm(`Delete ${item.name}? This action cannot be undone.`)) void run(() => api(`/api/items/${item.id}`, "DELETE"), "Item deleted."); }}>Delete</button>}
              </td></tr>)}
            </tbody></table></div>
            {!items.length && <EmptyState title="No inventory to adjust" description="Create an item to get started." />}
          </div>
        </>
      )}
      {section === "transactions" && (
        <>
          <div className="transaction-browser">
            <section className="content-card">
              <div className="table-heading"><div><strong>Transaction List</strong><span>{transactions.length} records</span></div></div>
              <div className="transaction-list">
                {transactions.map((row) => <button type="button" key={row.id} className={`transaction-row ${selectedTransaction?.id === row.id ? "selected" : ""}`} onClick={() => setSelectedTransaction(row)}>
                  <span><strong>{row.item_name}</strong><small>{row.type}</small></span><time>{dateLabel(row.date)}</time>
                </button>)}
                {!transactions.length && <EmptyState title="No transactions found" description="Change your filters or record a stock movement." />}
              </div>
            </section>
            <section className="content-card">
              <div className="table-heading"><div><strong>Transaction Details</strong></div></div>
              {selectedTransaction ? <div className="transaction-detail">
                <dl><dt>Type</dt><dd>{selectedTransaction.type}</dd><dt>Item Name</dt><dd>{selectedTransaction.item_name}</dd><dt>Quantity</dt><dd>{selectedTransaction.quantity}</dd><dt>Unit Price</dt><dd>{money(selectedTransaction.unit_price)}</dd><dt>Total Price</dt><dd>{money(selectedTransaction.total_price)}</dd><dt>Date</dt><dd>{dateLabel(selectedTransaction.date)}</dd></dl>
                {canDo("manage stock") && <div className="modal-actions"><button className="button primary" onClick={() => setModal("transaction")}>Edit transaction</button></div>}
              </div> : <EmptyState title="Select a transaction" description="Choose a transaction to view details." />}
            </section>
          </div>
        </>
      )}
      {section === "analytics" && (
        <>
          <div className="metric-grid">
            <Metric label="Current units" value={analytics.reduce((sum, item) => sum + item.current_quantity, 0).toLocaleString()} />
            <Metric label="Stock received" value={analytics.reduce((sum, item) => sum + item.total_stock_in, 0).toLocaleString()} />
            <Metric label="Stock issued" value={analytics.reduce((sum, item) => sum + item.total_stock_out, 0).toLocaleString()} />
            <Metric label="Inventory assets" value={money(analytics.reduce((sum, item) => sum + Number(item.inventory_assets), 0))} />
          </div>
          <div className="content-card">
            <div className="table-heading"><div><strong>Item performance</strong><span>Stock movement, turnover, and column formulas for the filtered results</span></div></div>
            <div className="table-wrap"><table className="analytics-table"><thead><tr><th>Item</th>{analyticsColumns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>
              {analytics.map((item) => <tr key={item.id}><td><strong>{item.item_name}</strong></td>{analyticsColumns.map((column) => <td key={column.key}>{formatAnalyticsValue(Number(item[column.key]), column.format)}</td>)}</tr>)}
            </tbody>
            {analytics.length > 0 && <tfoot>
              <tr className="analytics-formula-row"><th>Formula</th>{analyticsColumns.map((column) => <td key={column.key}>
                <select
                  aria-label={`${column.label} formula`}
                  value={selectedAnalyticsFormulas[column.key] || "sum"}
                  onChange={(event) => setSelectedAnalyticsFormulas((current) => ({ ...current, [column.key]: event.target.value as AnalyticsFormula }))}
                >
                  {analyticsFormulaOptions.map((formula) => <option key={formula.value} value={formula.value}>{formula.label}</option>)}
                </select>
              </td>)}</tr>
              <tr className="analytics-result-row"><th>Result</th>{analyticsColumns.map((column) => {
                const values = analytics.map((item) => Number(item[column.key])).filter(Number.isFinite);
                const formula = selectedAnalyticsFormulas[column.key] || "sum";
                const result = calculateAnalyticsFormula(values, formula);
                return <td key={column.key}>{formatAnalyticsValue(result, formula === "count" ? "number" : column.format)}</td>;
              })}</tr>
            </tfoot>}
            </table></div>
            {!analytics.length && <EmptyState title="No analytics available" description="Analytics appear as inventory activity is recorded." />}
          </div>
        </>
      )}
      {section === "summary" && (
        <>
          <div className="metric-grid">
            <Metric label="Inventory balance" value={totals.inventory.toLocaleString()} />
            <Metric label="Total stock in" value={totals.stockIn.toLocaleString()} />
            <Metric label="Total stock out" value={totals.stockOut.toLocaleString()} />
            <Metric label="Asset value" value={money(totals.assets)} />
          </div>
          <div className="content-card"><div className="table-heading"><div><strong>Inventory summary</strong><span>Filter by item and analytics date</span></div></div>
            <div className="table-wrap"><table><thead><tr><th>Item</th><th>Stock in</th><th>Stock out</th><th>Balance</th><th>Asset value</th><th>Updated</th></tr></thead><tbody>
              {reports.map((item) => <tr key={item.id}><td><strong>{item.item_name}</strong></td><td>{item.total_stock_in}</td><td>{item.total_stock_out}</td><td>{item.current_quantity}</td><td>{money(item.inventory_assets)}</td><td>{dateLabel(item.created_at)}</td></tr>)}
            </tbody></table></div>
            {!reports.length && <EmptyState title="No reports found" description="Adjust the search or date range." />}
          </div>
        </>
      )}
      {section === "admin" && isSuperAdmin && <TeamsView teams={teams} users={users} isSuperAdmin={isSuperAdmin} reload={() => void load()} run={run} />}
      {section === "user" && isSuperAdmin && <UsersView users={users} roles={roles} teams={teams} run={run} />}
      {section === "user" && !isSuperAdmin && <EmptyState title="Access restricted" description="User management is available to super admins only." />}
      {section === "roles" && targetUser && isSuperAdmin && <RolesView user={targetUser} roles={roles} run={run} />}
      {section === "roles" && !isSuperAdmin && <EmptyState title="Access restricted" description="Role management is available to super admins only." />}
      {section === "roles" && isSuperAdmin && !targetUser && <EmptyState title="Select a user" description="Open role management from the user list." />}
      {section === "admin" && !isSuperAdmin && <EmptyState title="Access restricted" description="Team administration is available to super admins only." />}
      </>}

      {modal === "item" && <Modal title={editingItem ? "Edit item / adjust quantity" : "Add inventory item"} onClose={() => { setModal(null); setEditingItem(null); }}>
        <form className="stack" onSubmit={(event) => void saveItem(event)}>
          <div className="form-grid">
            <label>Item name<input name="name" required defaultValue={editingItem?.name} /></label>
            <label>SKU<input name="sku" defaultValue={editingItem?.sku} placeholder="Auto-generated if blank" /></label>
            <label>Unit cost<input name="cost" type="number" min="0" step="0.01" required defaultValue={editingItem?.cost ?? 0} /></label>
            <label>Selling price<input name="price" type="number" min="0" step="0.01" required defaultValue={editingItem?.price ?? 0} /></label>
            <label>Category / type<input name="type" defaultValue={editingItem?.type ?? ""} /></label>
            <label>Brand<input name="brand" defaultValue={editingItem?.brand ?? ""} /></label>
            <label>Quantity<input name="quantity" type="number" min="0" step="1" required defaultValue={editingItem?.quantity ?? 0} /></label>
            <label>Image<input name="image" type="file" accept="image/png,image/jpeg,image/gif,image/webp" /></label>
          </div>
          <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save item"}</button></div>
        </form>
      </Modal>}
      {modal === "import" && <Modal title="Import inventory" onClose={() => setModal(null)}>
        <p className="muted">Start with the template to ensure your columns match the importer.</p>
        <a className="button secondary" href="/api/items/import-template">Download Excel template</a>
        <p className="muted">Fill in the Items sheet, keep its column headers unchanged, then upload the completed file.</p>
        <form className="stack" onSubmit={(event) => {
          event.preventDefault();
          const file = new FormData(event.currentTarget).get("file") as File;
          if (!file?.size) { setNotice({ kind: "error", message: "Choose a spreadsheet file first." }); return; }
          if (file.size > 6 * 1024 * 1024) { setNotice({ kind: "error", message: "Spreadsheet must be smaller than 6 MB." }); return; }
          const reader = new FileReader();
          reader.onload = () => void run(async () => {
            const base64 = String(reader.result).split(",")[1];
            const result = await api<{ imported: number }>("/api/items/import", "POST", { data: base64, filename: file.name });
            setModal(null);
            setNotice({ kind: "success", message: `${result.imported} items imported.` });
          }, "Spreadsheet imported.").catch((error) => setNotice({ kind: "error", message: error.message }));
          reader.onerror = () => setNotice({ kind: "error", message: "Could not read the file." });
          reader.readAsDataURL(file);
        }}>
          <label>CSV / XLSX file<input name="file" type="file" accept=".csv,.xlsx" required /></label>
          <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>Cancel</button><button className="button primary" disabled={busy}>Import file</button></div>
        </form>
      </Modal>}
      {modal === "transaction" && selectedTransaction && <Modal title="Edit transaction" onClose={() => setModal(null)}>
        <form className="stack" onSubmit={(event) => {
          event.preventDefault();
          const values = Object.fromEntries(new FormData(event.currentTarget).entries());
          void run(async () => {
            await api(`/api/transactions/${selectedTransaction.id}`, "PATCH", {
              quantity: Number(values.quantity),
              unit_price: Number(values.unit_price),
              date: String(values.date),
            });
            setModal(null);
          }, "Transaction updated.");
        }}>
          <div className="form-grid">
            <label>Quantity<input name="quantity" type="number" min="1" step="1" required defaultValue={selectedTransaction.quantity} /></label>
            <label>Unit price<input name="unit_price" type="number" min="0" step="0.01" required defaultValue={selectedTransaction.unit_price} /></label>
            <label>Date<input name="date" type="datetime-local" required defaultValue={String(selectedTransaction.date).replace(" ", "T").slice(0, 16)} /></label>
          </div>
          <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setModal(null)}>Cancel</button><button className="button primary" disabled={busy}>Save transaction</button></div>
        </form>
      </Modal>}
      {modal === "detail" && selectedItem && <Modal title={selectedItem.name} onClose={() => { setModal(null); setSelectedItem(null); }}>
        <div className="item-detail">
          {selectedItem.image && <img src={selectedItem.image.startsWith("/") ? selectedItem.image : `/storage/${selectedItem.image}`} alt={selectedItem.name} />}
          <dl><dt>SKU</dt><dd>{selectedItem.sku}</dd><dt>Brand</dt><dd>{selectedItem.brand || "—"}</dd><dt>Type</dt><dd>{selectedItem.type || "—"}</dd><dt>Quantity</dt><dd>{selectedItem.quantity}</dd><dt>Cost</dt><dd>{money(selectedItem.cost)}</dd><dt>Price</dt><dd>{money(selectedItem.price)}</dd><dt>Inventory value</dt><dd>{money(selectedItem.quantity * selectedItem.cost)}</dd></dl>
          <div className="modal-actions">{canDo("edit items") && <button className="button primary" onClick={() => { setEditingItem(selectedItem); setSelectedItem(null); setModal("item"); }}>Edit / adjust</button>}<button className="button secondary" onClick={() => { setModal(null); setSelectedItem(null); }}>Close</button></div>
        </div>
      </Modal>}
    </>
  );
}

function PageLoading() {
  return <section className="page-loading" role="status" aria-label="Loading page data" aria-live="polite">
    <span className="loading-spinner" aria-hidden="true" />
    <span>Loading latest data…</span>
    <div className="loading-skeleton-grid" aria-hidden="true">
      <i /><i /><i />
    </div>
    <div className="loading-skeleton-table" aria-hidden="true"><i /><i /><i /><i /></div>
  </section>;
}

function DashboardView({ summary, lowStock, recent }: {
  summary: { totalInventory: number; stockIn: number; stockOut: number; inventoryAssets: number };
  lowStock: Item[]; recent: Transaction[];
}) {
  const metrics = [
    { label: "Total inventory", value: summary.totalInventory.toLocaleString(), detail: "Units currently in stock", icon: "▦", tone: "blue" },
    { label: "Stock received", value: summary.stockIn.toLocaleString(), detail: "Units added", icon: "↗", tone: "green" },
    { label: "Stock issued", value: summary.stockOut.toLocaleString(), detail: "Units removed", icon: "↙", tone: "orange" },
    { label: "Inventory assets", value: money(summary.inventoryAssets), detail: "Value at unit cost", icon: "$", tone: "purple" },
  ];
  return <>
    <div className="welcome-panel"><div><p className="eyebrow">OVERVIEW</p><h2>Inventory at a glance</h2><p>Here’s what’s happening across your current workspace.</p></div><div className="welcome-art">▥</div></div>
    <div className="metric-grid">{metrics.map((metric) => <Metric key={metric.label} {...metric} />)}</div>
    <div className="split-grid dashboard-lower">
      <section className="content-card"><div className="table-heading"><div><strong>Recent transactions</strong><span>Latest stock activity</span></div><a className="text-button" href="/transactions">View all →</a></div>
        {recent.length ? <TransactionTable rows={recent} compact /> : <EmptyState title="No activity yet" description="New stock movements will appear here." />}
      </section>
      <section className="content-card"><div className="table-heading"><div><strong>Low stock</strong><span>Items with 5 or fewer units</span></div><span className="count-badge">{lowStock.length}</span></div>
        {lowStock.length ? <div className="compact-list">{lowStock.slice(0, 8).map((item) => <div className="compact-row" key={item.id}><span className="item-placeholder">{item.name.slice(0, 1)}</span><div><strong>{item.name}</strong><small>{item.sku}</small></div><span className="quantity-pill low">{item.quantity}</span></div>)}</div> : <EmptyState title="Stock levels look good" description="No low-stock items right now." />}
      </section>
    </div>
  </>;
}

function Metric({ label, value, detail, icon = "▦", tone = "blue" }: { label: string; value: string; detail?: string; icon?: string; tone?: string }) {
  return <article className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><span className="metric-label">{label}</span><strong className="metric-value">{value}</strong><small>{detail || "Based on current filters"}</small></article>;
}

function TransactionTable({ rows, compact = false }: { rows: Transaction[]; compact?: boolean }) {
  return rows.length ? <div className="table-wrap"><table><thead><tr><th>Item</th><th>Type</th><th>Quantity</th><th>Total</th><th>Date</th></tr></thead><tbody>
    {rows.map((row) => <tr key={row.id}><td><strong>{row.item_name}</strong>{row.sku && <small className="table-subtext">{row.sku}</small>}</td><td><span className={`type-pill ${row.type.includes("in") || row.type === "created" ? "positive" : row.type.includes("out") ? "negative" : ""}`}>{row.type}</span></td><td>{row.quantity > 0 ? "+" : ""}{row.quantity}</td><td>{money(row.total_price)}</td><td>{dateLabel(row.date)}</td></tr>)}
  </tbody></table>{compact && <div className="table-bottom-note">Showing the most recent inventory activity</div>}</div> : <EmptyState title="No transactions found" description="Change your filters or record a stock movement." />;
}

function TeamsView({ teams, users, isSuperAdmin, reload, run }: {
  teams: Team[]; users: UserRow[]; isSuperAdmin: boolean; reload: () => void;
  run: (action: () => Promise<unknown>, message: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [userId, setUserId] = useState("");
  const [teamId, setTeamId] = useState("");
  return <div className="split-grid">
    <section className="content-card"><div className="table-heading"><div><strong>Create a team</strong><span>Organize your workspaces</span></div></div>
      <form className="stack panel-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api("/api/teams", "POST", { name, description }); setName(""); setDescription(""); reload(); }, "Team created."); }}>
        <label>Team name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Main store" /></label>
        <label>Description<textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <button className="button primary">Create team</button>
      </form>
      {isSuperAdmin && users.length > 0 && <form className="stack panel-form border-top" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api(`/api/teams/${teamId}/members`, "POST", { user_id: Number(userId) }); }, "User added to team."); }}>
        <strong>Add a member</strong>
        <label>User<select required value={userId} onChange={(e) => setUserId(e.target.value)}><option value="">Select a user</option>{users.map((person) => <option key={person.id} value={person.id}>{person.name} ({person.email})</option>)}</select></label>
        <label>Team<select required value={teamId} onChange={(e) => setTeamId(e.target.value)}><option value="">Select a team</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
        <button className="button secondary">Add user</button>
      </form>}
    </section>
    <section className="content-card"><div className="table-heading"><div><strong>Teams</strong><span>{teams.length} workspaces</span></div></div>
      <div className="team-list">{teams.map((team) => <article className="team-card" key={team.id}>
        <div className="team-title"><span className="team-symbol">◇</span><div><strong>{team.name}</strong><small>{team.description || "No description"}</small></div></div>
        <div className="team-meta"><span>{team.member_count} members</span>{team.owner_name && <span>Owner: {team.owner_name}</span>}</div>
        {isSuperAdmin && <div className="row-actions">
          <div className="member-list">{users.filter((person) => person.teams?.some((teamRow) => teamRow.id === team.id)).map((person) => <span className="member-chip" key={person.id}>{person.name}<button title="Remove from team" onClick={() => void run(() => api(`/api/teams/${team.id}/members/${person.id}`, "DELETE"), "Member removed.")}>×</button></span>)}</div>
          <button className="text-button danger-text" onClick={() => { if (window.confirm(`Delete team ${team.name}?`)) void run(() => api(`/api/teams/${team.id}`, "DELETE"), "Team deleted."); }}>Delete team</button>
        </div>}
      </article>)}
        {!teams.length && <EmptyState title="No teams have been created" description="Create your first team to share inventory and assign members." />}
      </div>
    </section>
  </div>;
}

function UsersView({ users, roles, teams, run }: {
  users: UserRow[]; roles: Role[]; teams: Team[]; run: (action: () => Promise<unknown>, message: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [roleName, setRoleName] = useState("");
  const [teamId, setTeamId] = useState("");
  const [passwordUser, setPasswordUser] = useState<UserRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirmation, setNewPasswordConfirmation] = useState("");
  return <div className="content-stack">
    <section className="content-card"><div className="table-heading"><div><strong>Create a user directly</strong><span>Set their initial password and access without sending an invitation</span></div></div>
      <form className="stack panel-form" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await api("/api/users", "POST", {
            name, email, password, password_confirmation: passwordConfirmation,
            role: roleName || roles.find((role) => role.name === "viewer")?.name || roles[0]?.name,
            team_id: teamId || null,
          });
          setName(""); setEmail(""); setPassword(""); setPasswordConfirmation(""); setRoleName(""); setTeamId("");
        }, "User created.");
      }}>
        <div className="form-grid">
          <label>Full name<input required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Email address<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <label>Confirm password<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} /></label>
          <label>Role<select required value={roleName || roles.find((role) => role.name === "viewer")?.name || ""} onChange={(event) => setRoleName(event.target.value)}>{roles.map((role) => <option key={role.name} value={role.name}>{role.name}</option>)}</select></label>
          <label>Store (optional)<select value={teamId} onChange={(event) => setTeamId(event.target.value)}><option value="">No store</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
        </div>
        <div><button className="button primary">Create user</button></div>
      </form>
    </section>
    <section className="content-card"><div className="table-heading"><div><strong>Invite a user</strong><span>They’ll receive a secure account setup link by email</span></div></div>
      <form className="invite-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api("/api/users/invite", "POST", { email: inviteEmail }); setInviteEmail(""); }, "Invitation sent."); }}>
        <input required type="email" placeholder="name@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} /><button className="button primary">Send invitation</button>
      </form>
    </section>
    <section className="content-card"><div className="table-heading"><div><strong>Users</strong><span>{users.length} accounts</span></div></div>
      <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Team</th><th>Joined</th><th /></tr></thead><tbody>{users.map((person) => <tr key={person.id}>
        <td><strong>{person.name}</strong></td><td>{person.email}</td><td><div className="role-actions"><select aria-label={`Role for ${person.name}`} value={person.roles[0] || ""} onChange={(e) => void run(() => api(`/api/users/${person.id}/role`, "PATCH", { role: e.target.value }), "Role updated.")}><option value="">No role</option>{roles.map((role) => <option key={role.name}>{role.name}</option>)}</select><Link className="text-button" href={`/roles/${person.id}`}>Manage roles</Link></div></td>
        <td>{person.teams?.map((team) => team.name).join(", ") || "—"}</td><td>{person.created_at ? dateLabel(person.created_at) : "—"}</td>
        <td><div className="row-actions"><button className="text-button" onClick={() => { setPasswordUser(person); setNewPassword(""); setNewPasswordConfirmation(""); }}>Change password</button><button className="text-button danger-text" onClick={() => { if (window.confirm(`Delete ${person.name}'s account?`)) void run(() => api(`/api/users/${person.id}`, "DELETE"), "User deleted."); }}>Delete</button></div></td>
      </tr>)}</tbody></table></div>
      {!users.length && <EmptyState title="No users found" description="Invite someone to get started." />}
    </section>
    {passwordUser && <Modal title={`Change password for ${passwordUser.name}`} onClose={() => setPasswordUser(null)}>
      <form className="stack" onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await api(`/api/users/${passwordUser.id}/password`, "PATCH", {
            password: newPassword, password_confirmation: newPasswordConfirmation,
          });
          setPasswordUser(null);
          setNewPassword(""); setNewPasswordConfirmation("");
        }, "Password updated.");
      }}>
        <label>New password<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label>
        <label>Confirm new password<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPasswordConfirmation} onChange={(event) => setNewPasswordConfirmation(event.target.value)} /></label>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setPasswordUser(null)}>Cancel</button><button className="button primary">Save password</button></div>
      </form>
    </Modal>}
  </div>;
}

function RolesView({ user, roles, run }: {
  user: UserRow; roles: Role[]; run: (action: () => Promise<unknown>, message: string) => Promise<void>;
}) {
  const [newRole, setNewRole] = useState("");
  return <div className="content-stack">
    <section className="content-card"><div className="table-heading"><div><strong>Roles for {user.name}</strong><span>Assign access roles to this account</span></div></div>
      <div className="role-list">{roles.map((role) => {
        const active = user.roles.includes(role.name);
        return <label className="role-row" key={role.name}><span><strong>{role.name}</strong><small>{role.name === "super admin" ? "Full platform access" : role.name === "team admin" ? "Manage members and team inventory" : role.name === "editor" ? "Create and edit inventory" : "View inventory and reports"}</small></span>
          <button className={`button ${active ? "secondary" : "primary"}`} onClick={() => void run(() => api("/api/roles", "POST", { action: active ? "remove" : "add", user_id: user.id, role: role.name }), active ? "Role removed." : "Role added.")}>{active ? "Remove" : "Assign"}</button>
        </label>;
      })}</div>
    </section>
    <section className="content-card"><div className="table-heading"><div><strong>Create a role</strong><span>New roles can be assigned here and from User management</span></div></div>
      <form className="invite-form" onSubmit={(event) => { event.preventDefault(); void run(async () => { await api("/api/roles", "POST", { action: "create", name: newRole }); setNewRole(""); }, "Role created."); }}>
        <input required value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder="e.g. warehouse manager" /><button className="button primary">Create role</button>
      </form>
    </section>
  </div>;
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header><h2 id="modal-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close">×</button></header>{children}</section>
  </div>;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><span>▤</span><strong>{title}</strong><p>{description}</p></div>;
}
