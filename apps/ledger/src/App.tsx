import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { loadSample } from "./sample";
import {
  CountUp,
  EmptyState,
  Fab,
  GhostModeBanner,
  PageTransition,
  Segmented,
  Sheet,
  StaggerList,
  SyncPill,
  TabBar,
  Wisp,
  match,
  navigate,
  newId,
  useCollection,
  useDoc,
  useMutate,
  useRoute,
  useToast,
  useSpaces,
  SpaceSwitcher,
  ThemeToggle,
  ScareTransitions,
} from "@afterlife/kit";

/* ---------------- schema ---------------- */
type Customer = { name: string; phone: string; createdAt: number };
type Entry = { customer: string; kind: "credit" | "payment"; amount: number; note: string; at: number };
type Shop = { name: string; currency: string };

const rupees = (currency: string) => (n: number) =>
  `${currency}${currency.length > 1 ? " " : ""}${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

function useShop(): Shop {
  const shop = useDoc<Shop>("settings", "shop");
  const { spaces, current } = useSpaces();
  const local = spaces.find((s) => s.id === current)?.name;
  return { name: shop?.name || local || "My shop", currency: shop?.currency || "$" };
}

function useBalances() {
  const entries = useCollection<Entry>("entries");
  return useMemo(() => {
    const map = new Map<string, { balance: number; last: number }>();
    for (const e of entries) {
      const cur = map.get(e.customer) ?? { balance: 0, last: 0 };
      cur.balance += e.kind === "credit" ? e.amount : -e.amount;
      cur.last = Math.max(cur.last, e.at);
      map.set(e.customer, cur);
    }
    return { map, entries };
  }, [entries]);
}

const ago = (t: number) => {
  if (!t) return "no entries yet";
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

/* ---------------- icons (inline, offline) ---------------- */
const Icon = {
  people: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.6 5.2" />
    </svg>
  ),
  scroll: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 3h11a3 3 0 0 1 3 3v1h-4M6 3a3 3 0 0 0-3 3v1h4M6 3v15a3 3 0 0 0 3 3h9a2 2 0 0 0 2-2V7" />
      <path d="M10 9h6M10 13h6M10 17h4" />
    </svg>
  ),
  crypt: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M5 21V10a7 7 0 0 1 14 0v11z" />
      <path d="M12 9v6M9.5 11.5h5M3 21h18" />
    </svg>
  ),
  search: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  ),
  back: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  ),
};

/* ---------------- app ---------------- */
export function App() {
  const route = useRoute();
  const tab = route.segments[0] === "activity" ? "activity" : route.segments[0] === "crypt" ? "crypt" : "people";
  const customerParams = match("/c/:id", route);
  const shop = useShop();
  const { current, spaces, rename } = useSpaces();
  // The shop's name syncs with its data; keep this device's shop list label in step with it.
  useEffect(() => {
    const local = spaces.find((s) => s.id === current);
    if (local && shop.name && local.name !== shop.name) rename(current, shop.name);
  }, [shop.name, current, spaces, rename]);

  return (
    <div className="al-shell">
      <header className="al-topbar">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="al-brand">Ledger After Dark</h1>
          <SpaceSwitcher noun="shop" label={shop.name} />
        </div>
        <div className="al-topbar-actions">
          <ThemeToggle />
          <SyncPill />
        </div>
      </header>
      <GhostModeBanner />
      <ScareTransitions route={route} character="ghost" />
      <PageTransition route={route}>
        {customerParams ? (
          <CustomerScreen id={customerParams.id!} />
        ) : tab === "activity" ? (
          <ActivityScreen />
        ) : tab === "crypt" ? (
          <CryptScreen />
        ) : (
          <HomeScreen />
        )}
      </PageTransition>
      {!customerParams && (
        <TabBar
          active={tab}
          onSelect={(id) => navigate(id === "people" ? "/" : `/${id}`)}
          tabs={[
            { id: "people", label: "Customers", icon: Icon.people },
            { id: "activity", label: "Ledger", icon: Icon.scroll },
            { id: "crypt", label: "Crypt", icon: Icon.crypt },
          ]}
        />
      )}
    </div>
  );
}

/* ---------------- home ---------------- */
function HomeScreen() {
  const customers = useCollection<Customer>("customers");
  const { map, entries } = useBalances();
  const shop = useShop();
  const fmt = rupees(shop.currency);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);

  const totalOwed = [...map.values()].reduce((s, v) => s + Math.max(0, v.balance), 0);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const collected = entries.filter((e) => e.kind === "payment" && e.at >= monthStart).reduce((s, e) => s + e.amount, 0);
  const owing = [...map.values()].filter((v) => v.balance > 0).length;

  const list = customers
    .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q))
    .sort((a, b) => (map.get(b.id)?.balance ?? 0) - (map.get(a.id)?.balance ?? 0));

  return (
    <>
      <div className="al-split">
      <div className="al-aside">
      <motion.section className="hero-total" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="label">Owed to you</div>
        <div className="big">
          <CountUp value={totalOwed} format={fmt} />
        </div>
        <div className="hero-stats">
          <div>
            <b>
              <CountUp value={collected} format={fmt} />
            </b>
            collected this month
          </div>
          <div>
            <b>{owing}</b>
            customers owe
          </div>
        </div>
        <div className="lantern" aria-hidden>
          <Wisp mood={totalOwed > 0 ? "idle" : "happy"} size={74} />
        </div>
      </motion.section>
      </div>

      <div>
      <div className="search">
        {Icon.search}
        <input
          className="al-input"
          placeholder="Search name or phone"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search customers"
        />
      </div>

      {customers.length === 0 ? (
        <EmptyState title="No souls on the books">
          Add your first customer. It saves instantly, even with no signal.
          <SampleButton />
        </EmptyState>
      ) : list.length === 0 ? (
        <EmptyState title="Nobody by that name" mood="error">
          Not even in the afterlife.
        </EmptyState>
      ) : (
        <StaggerList>
          {list.map((c) => {
            const b = map.get(c.id);
            const bal = b?.balance ?? 0;
            return (
              <button key={c.id} className="al-row" onClick={() => navigate(`/c/${c.id}`)}>
                <span className="al-avatar">{c.name.slice(0, 1).toUpperCase()}</span>
                <span className="al-grow">
                  <span className="al-title">{c.name}</span>
                  <span className="al-sub">{ago(b?.last ?? 0)}</span>
                </span>
                <span className={`al-money ${bal > 0 ? "owe" : bal < 0 ? "advance" : "settled"}`}>
                  {!b ? "New" : bal === 0 ? "Settled" : fmt(bal)}
                  {bal < 0 && <span className="al-sub"> adv</span>}
                </span>
              </button>
            );
          })}
        </StaggerList>
      )}
      </div>
      </div>

      <Fab onClick={() => setAdding(true)}>+ Customer</Fab>
      <AddCustomer open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function SampleButton() {
  const { put } = useMutate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="al-btn"
      style={{ marginTop: 14 }}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await loadSample(put);
        toast("A shop's ledger has been summoned");
      }}
    >
      {busy ? "Summoning…" : "Try it with a sample shop"}
    </button>
  );
}

function AddCustomer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { put } = useMutate();
  const toast = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = newId();
    await put("customers", id, { name: name.trim(), phone: phone.trim(), createdAt: Date.now() });
    setName("");
    setPhone("");
    onClose();
    toast(`${name.trim()} added to the books`);
    navigate(`/c/${id}`);
  };
  return (
    <Sheet open={open} onClose={onClose} title="New customer">
      <form onSubmit={save}>
        <label className="al-field">
          <span>Name</span>
          <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </label>
        <label className="al-field">
          <span>Phone with country code (for WhatsApp)</span>
          <input className="al-input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 010 0199" />
        </label>
        <button className="al-btn al-btn--primary al-btn--block">Add customer</button>
      </form>
    </Sheet>
  );
}

/* ---------------- customer ---------------- */
function CustomerScreen({ id }: { id: string }) {
  const customer = useDoc<Customer>("customers", id);
  const { map, entries } = useBalances();
  const shop = useShop();
  const fmt = rupees(shop.currency);
  const [sheet, setSheet] = useState<null | "credit" | "payment">(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { remove } = useMutate();
  const toast = useToast();

  if (!customer)
    return (
      <EmptyState title="This customer has vanished" mood="error">
        <button className="al-btn" onClick={() => navigate("/")} style={{ marginTop: 12 }}>
          Back to customers
        </button>
      </EmptyState>
    );

  const bal = map.get(id)?.balance ?? 0;
  const mine = entries.filter((e) => e.customer === id).sort((a, b) => b.at - a.at);
  const waNumber = customer.phone.replace(/\D/g, "");
  const waText = encodeURIComponent(
    `Hi ${customer.name}, a friendly reminder from ${shop.name}: your balance is ${fmt(bal)}. Thank you!`,
  );

  return (
    <>
      <button className="back" onClick={() => navigate("/")}>
        {Icon.back} Customers
      </button>
      <div className="detail-head">
        <div className="al-title" style={{ fontSize: 20 }}>
          {customer.name}
        </div>
        <div className="al-sub">{customer.phone || "no phone"}</div>
        <motion.div
          key={bal}
          className={`big ${bal > 0 ? "owe" : bal < 0 ? "advance" : "settled"}`}
          initial={{ scale: 0.9, opacity: 0.4 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 18 }}
        >
          <CountUp value={Math.abs(bal)} format={fmt} />
        </motion.div>
        <div className="al-sub">{bal > 0 ? "they owe you" : bal < 0 ? "paid in advance" : "all settled — rest in peace"}</div>
      </div>

      <div className="action-pair">
        <motion.button whileTap={{ scale: 0.95 }} className="al-btn btn-gave" onClick={() => setSheet("credit")}>
          Gave credit
        </motion.button>
        <motion.button whileTap={{ scale: 0.95 }} className="al-btn btn-got" onClick={() => setSheet("payment")}>
          Got payment
        </motion.button>
      </div>
      {bal > 0 && waNumber.length >= 10 && (
        <a className="al-btn al-btn--block wa" href={`https://wa.me/${waNumber}?text=${waText}`} target="_blank" rel="noreferrer">
          Send WhatsApp reminder
        </a>
      )}

      <h2 className="al-h2">The ledger</h2>
      {mine.length === 0 ? (
        <EmptyState title="A blank page">Record the first credit or payment.</EmptyState>
      ) : (
        <StaggerList>
          {mine.map((e) => (
            <div key={e.id} className="ledger-line">
              <span className={`kind ${e.kind}`}>{e.kind === "credit" ? "↑" : "↓"}</span>
              <span className="al-grow">
                <span className="al-title">{e.note || (e.kind === "credit" ? "Credit given" : "Payment received")}</span>
                <span className="al-sub">{new Date(e.at).toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              </span>
              <span className={`al-money ${e.kind === "credit" ? "owe" : "settled"}`}>
                {e.kind === "credit" ? "+" : "−"}
                {fmt(e.amount)}
              </span>
              <button
                className="al-iconbtn"
                aria-label="Delete entry"
                onClick={async () => {
                  await remove("entries", e.id);
                  toast("Entry banished", "idle");
                }}
              >
                ×
              </button>
            </div>
          ))}
        </StaggerList>
      )}

      <div style={{ marginTop: 28 }}>
        {confirmDelete ? (
          <div className="al-card" style={{ display: "grid", gap: 10 }}>
            <span>Remove {customer.name} and hide their ledger?</span>
            <div className="action-pair" style={{ margin: 0 }}>
              <button className="al-btn" onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
              <button
                className="al-btn al-btn--danger"
                onClick={async () => {
                  await remove("customers", id);
                  toast(`${customer.name} has crossed over`, "idle");
                  navigate("/");
                }}
              >
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button className="al-btn al-btn--ghost al-btn--block al-muted" onClick={() => setConfirmDelete(true)}>
            Remove customer
          </button>
        )}
      </div>

      <AddEntry customer={id} kind={sheet} onClose={() => setSheet(null)} currency={shop.currency} />
    </>
  );
}

function AddEntry({
  customer,
  kind,
  onClose,
  currency,
}: {
  customer: string;
  kind: null | "credit" | "payment";
  onClose: () => void;
  currency: string;
}) {
  const { put } = useMutate();
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [k, setK] = useState<"credit" | "payment">("credit");
  const open = kind !== null;
  useEffect(() => {
    if (kind) setK(kind);
  }, [kind]);
  const current = k;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n <= 0) return;
    await put("entries", newId(), { customer, kind: current, amount: n, note: note.trim(), at: Date.now() });
    toast(current === "credit" ? `${currency}${n} written in the ledger` : `${currency}${n} received`);
    setAmount("");
    setNote("");
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={current === "credit" ? "Gave credit" : "Got payment"}>
      <form onSubmit={save}>
        <Segmented
          label="Entry type"
          value={current}
          onChange={setK}
          options={[
            { value: "credit", label: "Gave credit" },
            { value: "payment", label: "Got payment" },
          ]}
        />
        <label className="al-field">
          <span>Amount ({currency})</span>
          <input
            className="al-input al-input--big"
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
            placeholder="0"
            autoFocus
            required
          />
        </label>
        <label className="al-field">
          <span>Note (optional)</span>
          <input className="al-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bread, eggs, coffee" />
        </label>
        <button className="al-btn al-btn--primary al-btn--block">Save</button>
      </form>
    </Sheet>
  );
}

/* ---------------- activity ---------------- */
function ActivityScreen() {
  const { entries } = useBalances();
  const customers = useCollection<Customer>("customers");
  const shop = useShop();
  const fmt = rupees(shop.currency);
  const names = new Map(customers.map((c) => [c.id, c.name]));
  const recent = [...entries].sort((a, b) => b.at - a.at).slice(0, 60);
  return (
    <>
      <h2 className="al-h2" style={{ marginTop: 4 }}>
        Every whisper, in order
      </h2>
      {recent.length === 0 ? (
        <EmptyState title="Silence in the ledger">Entries from every linked phone appear here.</EmptyState>
      ) : (
        <StaggerList>
          {recent.map((e) => (
            <button key={e.id} className="ledger-line al-row" onClick={() => navigate(`/c/${e.customer}`)}>
              <span className={`kind ${e.kind}`}>{e.kind === "credit" ? "↑" : "↓"}</span>
              <span className="al-grow">
                <span className="al-title">{names.get(e.customer) ?? "Departed customer"}</span>
                <span className="al-sub">
                  {e.note ? `${e.note} · ` : ""}
                  {ago(e.at)}
                </span>
              </span>
              <span className={`al-money ${e.kind === "credit" ? "owe" : "settled"}`}>
                {e.kind === "credit" ? "+" : "−"}
                {fmt(e.amount)}
              </span>
            </button>
          ))}
        </StaggerList>
      )}
    </>
  );
}

/* ---------------- settings ("the crypt") ---------------- */
function CryptScreen() {
  const shop = useShop();
  const { put } = useMutate();
  const toast = useToast();
  const [name, setName] = useState(shop.name);
  const [currency, setCurrency] = useState(shop.currency);
  return (
    <>
      <h2 className="al-h2" style={{ marginTop: 4 }}>
        The crypt
      </h2>
      <form
        className="al-card"
        onSubmit={async (e) => {
          e.preventDefault();
          await put("settings", "shop", { name: name.trim() || "My shop", currency: currency.trim() || "$" });
          toast("Shop details saved");
        }}
      >
        <label className="al-field">
          <span>Shop name</span>
          <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="al-field">
          <span>Currency symbol</span>
          <input className="al-input" value={currency} onChange={(e) => setCurrency(e.target.value)} />
        </label>
        <button className="al-btn al-btn--primary al-btn--block">Save</button>
      </form>
      <div className="al-card" style={{ marginTop: 12, display: "flex", gap: 12, alignItems: "center" }}>
        <Wisp mood="happy" size={56} />
        <div className="al-sub">
          Your ledger lives on this phone first. Tap the status chip at the top to link a helper's phone — changes from
          both merge safely, even if you were both offline for days.
        </div>
      </div>
    </>
  );
}

