import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import {
  Brewing,
  Candle,
  CountUp,
  DecorLayer,
  EmptyState,
  Fab,
  GhostModeBanner,
  LANGUAGES,
  LanguagePicker,
  PageTransition,
  PhotoCapture,
  PhotoThumb,
  Pumpkin,
  ScareTransitions,
  Segmented,
  Sheet,
  SoundToggle,
  SpaceSwitcher,
  StaggerList,
  SyncPill,
  TabBar,
  ThemeToggle,
  Tombstone,
  Tour,
  Wisp,
  match,
  navigate,
  newId,
  play,
  useCollection,
  useDoc,
  useLang,
  useMutate,
  usePractice,
  useRoute,
  useSpaces,
  useToast,
  type LangCode,
  type TourStep,
} from "@afterlife/kit";
import { CHANNELS, POPULAR } from "./channels";
import { loadSample } from "./sample";
import { reminderIn, useT } from "./strings";

/* ---------------- schema ---------------- */
type Customer = { name: string; phone: string; createdAt: number };
type Entry = { customer: string; kind: "credit" | "payment"; amount: number; note: string; at: number; photo?: string };
type Shop = { name: string; currency: string };

const money = (currency: string) => (n: number) =>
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

function useAgo() {
  const t = useT();
  return (when: number) => {
    if (!when) return t("noEntries");
    const d = Math.floor((Date.now() - when) / 86400000);
    return d <= 0 ? t("today") : d === 1 ? t("yesterday") : t("daysAgo", { n: d });
  };
}

/* ---------------- icons ---------------- */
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
  bell: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  ),
};

/* ---------------- app ---------------- */
export function App() {
  const route = useRoute();
  const t = useT();
  const tab = route.segments[0] === "activity" ? "activity" : route.segments[0] === "crypt" ? "crypt" : "people";
  const customerParams = match("/c/:id", route);
  const shop = useShop();
  const { current, spaces, rename } = useSpaces();
  useEffect(() => {
    const local = spaces.find((s) => s.id === current);
    if (local && shop.name && local.name !== shop.name) rename(current, shop.name);
  }, [shop.name, current, spaces, rename]);

  const customers = useCollection<Customer>("customers");
  const toast = useToast();
  const [touring, setTouring] = useState(false);
  const practice = usePractice({
    name: "Moonlight Corner Store",
    hasData: customers.length > 0,
    load: (put) => loadSample(put),
    onFresh: (how) => (how === "open" ? setTouring(true) : toast(t("practiceReady"))),
  });

  const steps: TourStep[] = useMemo(
    () => [
      {
        id: "l1",
        title: t("tour1Title"),
        body: t("tour1Body"),
        before: () => navigate("/"),
      },
      {
        id: "l2",
        title: t("tour2Title"),
        body: t("tour2Body"),
        target: ".hero-total",
      },
      {
        id: "l3",
        title: t("tour3Title"),
        body: t("tour3Body"),
        target: ".search",
      },
      {
        id: "l4",
        title: t("tour4Title"),
        body: t("tour4Body"),
        target: ".al-fab",
      },
      {
        id: "l5",
        title: t("tour5Title"),
        body: t("tour5Body"),
        target: "[data-tour=language]",
      },
      {
        id: "l6",
        title: t("tour6Title"),
        body: t("tour6Body"),
        target: "[data-tour=spaces]",
      },
    ],
    [t]
  );

  return (
    <div className="al-shell">
      <DecorLayer preset="shop" />
      <Brewing open={practice.loading} label={t("summoningShop")} />
      <Tour
        open={touring}
        steps={steps}
        labels={{
          next: t("tourNext"),
          back: t("tourBack"),
          skip: t("tourSkip"),
          done: t("tourDone"),
        }}
        onClose={() => {
          setTouring(false);
          navigate("/");
        }}
      />
      <header className="al-topbar">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="al-brand">Ledger After Dark</h1>
          <SpaceSwitcher noun="shop" label={shop.name} badges={practice.badges} actions={[{ label: t("importPractice"), icon: "✨", onClick: practice.importPractice }, { label: t("takeTour"), icon: "👻", onClick: () => setTouring(true) }]} />
        </div>
        <div className="al-topbar-actions">
          <span className="al-hide-mobile">
            <LanguagePicker title={t("language")} />
          </span>
          <span className="al-hide-mobile">
            <ThemeToggle />
          </span>
          <SoundToggle />
          <SyncPill />
        </div>
      </header>
      <GhostModeBanner />
      <ScareTransitions route={route} character={["ghost", "spiders", "pumpkin", "lightning", "fog", "eyes"]} />
      <PageTransition route={route}>
        {customerParams ? (
          <CustomerScreen id={customerParams.id!} />
        ) : tab === "activity" ? (
          <ActivityScreen />
        ) : tab === "crypt" ? (
          <CryptScreen />
        ) : (
          <HomeScreen onPractice={practice.importPractice} />
        )}
      </PageTransition>
      {!customerParams && (
        <TabBar
          active={tab}
          onSelect={(id) => navigate(id === "people" ? "/" : `/${id}`)}
          tabs={[
            { id: "people", label: t("tabCustomers"), icon: Icon.people },
            { id: "activity", label: t("tabLedger"), icon: Icon.scroll },
            { id: "crypt", label: t("tabCrypt"), icon: Icon.crypt },
          ]}
        />
      )}
    </div>
  );
}

/* ---------------- home ---------------- */
function HomeScreen({ onPractice }: { onPractice: () => void }) {
  const t = useT();
  const ago = useAgo();
  const customers = useCollection<Customer>("customers");
  const { map, entries } = useBalances();
  const shop = useShop();
  const fmt = money(shop.currency);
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
    <div className="al-split">
      <div className="al-aside">
        <motion.section className="hero-total" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="label">{t("owedToYou")}</div>
          <div className="big">
            <CountUp value={totalOwed} format={fmt} />
          </div>
          <div className="hero-stats">
            <div>
              <b>
                <CountUp value={collected} format={fmt} />
              </b>
              {t("collectedMonth")}
            </div>
            <div>
              <b>{owing}</b>
              {t("customersOwe")}
            </div>
          </div>
          <div className="lantern" aria-hidden={false}>
            <Wisp mood={totalOwed > 0 ? "idle" : "happy"} size={74} />
          </div>
          <div className="hero-props">
            <Candle height={34} style={{ position: "relative" }} />
            <Pumpkin size={44} style={{ position: "relative" }} />
          </div>
        </motion.section>
      </div>

      <div>
        <div className="search">
          {Icon.search}
          <input className="al-input" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("search")} />
        </div>

        {customers.length === 0 ? (
          <EmptyState title={t("emptyTitle")}>
            {t("emptyBody")}
            <button
              className="al-btn"
              style={{ marginTop: 14 }}
              onClick={() => {
                onPractice();
              }}
            >
              {t("importPractice")}
            </button>
          </EmptyState>
        ) : list.length === 0 ? (
          <EmptyState title={t("noMatch")} mood="error">
            {t("noMatchBody")}
          </EmptyState>
        ) : (
          <StaggerList>
            {list.map((c) => {
              const b = map.get(c.id);
              const bal = b?.balance ?? 0;
              return (
                <motion.button
                  key={c.id}
                  className="al-row"
                  onClick={() => {
                    play("whoosh");
                    navigate(`/c/${c.id}`);
                  }}
                  whileHover={{ x: 4 }}
                >
                  <span className="al-avatar">{c.name.slice(0, 1).toUpperCase()}</span>
                  <span className="al-grow">
                    <span className="al-title">{c.name}</span>
                    <span className="al-sub">{ago(b?.last ?? 0)}</span>
                  </span>
                  <span className={`al-money ${bal > 0 ? "owe" : bal < 0 ? "advance" : "settled"}`}>
                    {!b ? t("newShort") : bal === 0 ? t("settledShort") : fmt(bal)}
                    {bal < 0 && <span className="al-sub"> {t("advShort")}</span>}
                  </span>
                </motion.button>
              );
            })}
          </StaggerList>
        )}
      </div>

      <Fab onClick={() => setAdding(true)}>{t("addCustomer")}</Fab>
      <AddCustomer open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function AddCustomer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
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
    toast(t("toastAdded", { name: name.trim() }));
    navigate(`/c/${id}`);
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("newCustomer")}>
      <form onSubmit={save}>
        <label className="al-field">
          <span>{t("name")}</span>
          <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </label>
        <label className="al-field">
          <span>{t("phone")}</span>
          <input className="al-input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 010 0199" />
        </label>
        <button className="al-btn al-btn--primary al-btn--block">{t("addCustomerBtn")}</button>
      </form>
    </Sheet>
  );
}

/* ---------------- customer ---------------- */
function EntryPhoto({ id }: { id: string }) {
  const p = useDoc<{ data: string }>("photos", id);
  return p?.data ? <PhotoThumb src={p.data} size={40} /> : null;
}

function CustomerScreen({ id }: { id: string }) {
  const t = useT();
  const customer = useDoc<Customer>("customers", id);
  const { map, entries } = useBalances();
  const shop = useShop();
  const fmt = money(shop.currency);
  const [sheet, setSheet] = useState<null | "credit" | "payment">(null);
  const [reminding, setReminding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { remove } = useMutate();
  const toast = useToast();

  if (!customer)
    return (
      <EmptyState title={t("vanished")} mood="error">
        <button className="al-btn" onClick={() => navigate("/")} style={{ marginTop: 12 }}>
          {t("backToCustomers")}
        </button>
      </EmptyState>
    );

  const bal = map.get(id)?.balance ?? 0;
  const mine = entries.filter((e) => e.customer === id).sort((a, b) => b.at - a.at);

  return (
    <div className="detail-wrap">
      <button
        className="back"
        onClick={() => {
          play("whoosh");
          navigate("/");
        }}
      >
        {Icon.back} {t("tabCustomers")}
      </button>
      <div className="detail-head">
        <div className="al-title" style={{ fontSize: 20 }}>
          {customer.name}
        </div>
        <div className="al-sub">{customer.phone || "—"}</div>
        <motion.div
          key={bal}
          className={`big ${bal > 0 ? "owe" : bal < 0 ? "advance" : "settled"}`}
          initial={{ scale: 0.8, opacity: 0.4, rotate: -3 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 12 }}
        >
          <CountUp value={Math.abs(bal)} format={fmt} />
        </motion.div>
        <div className="al-sub">{bal > 0 ? t("theyOwe") : bal < 0 ? t("advance") : t("settled")}</div>
      </div>

      <div className="action-pair">
        <motion.button whileTap={{ scale: 0.95 }} className="al-btn btn-gave" onClick={() => setSheet("credit")}>
          {t("gaveCredit")}
        </motion.button>
        <motion.button whileTap={{ scale: 0.95 }} className="al-btn btn-got" onClick={() => setSheet("payment")}>
          {t("gotPayment")}
        </motion.button>
      </div>
      {bal > 0 && (
        <motion.button className="al-btn al-btn--block remind" whileTap={{ scale: 0.97 }} onClick={() => setReminding(true)}>
          <motion.span animate={{ rotate: [0, -16, 14, -8, 0] }} transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 2.4 }} style={{ display: "inline-flex" }}>
            {Icon.bell}
          </motion.span>
          {t("sendReminder")}
        </motion.button>
      )}

      <h2 className="al-h2">{t("theLedger")}</h2>
      {mine.length === 0 ? (
        <EmptyState title={t("blankPage")}>{t("blankBody")}</EmptyState>
      ) : (
        <StaggerList>
          {mine.map((e) => (
            <div key={e.id} className="ledger-line">
              <span className={`kind ${e.kind}`}>{e.kind === "credit" ? "↑" : "↓"}</span>
              {e.photo && <EntryPhoto id={e.photo} />}
              <span className="al-grow">
                <span className="al-title">{e.note || (e.kind === "credit" ? t("creditDefault") : t("paymentDefault"))}</span>
                <span className="al-sub">{new Date(e.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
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
                  toast(t("entryBanished"), "idle");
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
            <span>{t("removeQ", { name: customer.name })}</span>
            <div className="action-pair" style={{ margin: 0 }}>
              <button className="al-btn" onClick={() => setConfirmDelete(false)}>
                {t("keep")}
              </button>
              <button
                className="al-btn al-btn--danger"
                onClick={async () => {
                  await remove("customers", id);
                  toast(t("crossedOver", { name: customer.name }), "idle");
                  navigate("/");
                }}
              >
                {t("remove")}
              </button>
            </div>
          </div>
        ) : (
          <button className="al-btn al-btn--ghost al-btn--block al-muted" onClick={() => setConfirmDelete(true)}>
            {t("removeCustomer")}
          </button>
        )}
      </div>

      <AddEntry customer={id} kind={sheet} onClose={() => setSheet(null)} currency={shop.currency} />
      <ReminderSheet open={reminding} onClose={() => setReminding(false)} customer={customer} amount={fmt(bal)} shop={shop.name} />
    </div>
  );
}

function AddEntry({ customer, kind, onClose, currency }: { customer: string; kind: null | "credit" | "payment"; onClose: () => void; currency: string }) {
  const t = useT();
  const { put } = useMutate();
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [k, setK] = useState<"credit" | "payment">("credit");
  const open = kind !== null;
  useEffect(() => {
    if (kind) setK(kind);
  }, [kind]);
  const fmt = money(currency);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n <= 0) return;
    let photoId: string | undefined;
    if (photo) {
      photoId = newId();
      await put("photos", photoId, { data: photo });
    }
    await put("entries", newId(), { customer, kind: k, amount: n, note: note.trim(), at: Date.now(), ...(photoId ? { photo: photoId } : {}) });
    play(k === "payment" ? "coin" : "pop");
    toast(k === "credit" ? t("toastCredit", { amount: fmt(n) }) : t("toastPaid", { amount: fmt(n) }));
    setAmount("");
    setNote("");
    setPhoto(null);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={k === "credit" ? t("gaveCredit") : t("gotPayment")}>
      <form onSubmit={save}>
        <Segmented
          label="Entry type"
          value={k}
          onChange={setK}
          options={[
            { value: "credit", label: t("gaveCredit") },
            { value: "payment", label: t("gotPayment") },
          ]}
        />
        <label className="al-field">
          <span>{t("amount", { c: currency })}</span>
          <input
            className="al-input al-input--big"
            inputMode="numeric"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d]/g, ""));
              play("tick");
            }}
            placeholder="0"
            autoFocus
            required
          />
        </label>
        <label className="al-field">
          <span>{t("note")}</span>
          <input className="al-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePlaceholder")} />
        </label>
        <div className="al-field">
          <span>{t("proof")}</span>
        </div>
        <PhotoCapture value={photo} onChange={setPhoto} label={t("proof")} />
        <button className="al-btn al-btn--primary al-btn--block">{t("save")}</button>
      </form>
    </Sheet>
  );
}

/* ---------------- reminders: any app, any language ---------------- */
function ReminderSheet({ open, onClose, customer, amount, shop }: { open: boolean; onClose: () => void; customer: Customer; amount: string; shop: string }) {
  const t = useT();
  const ui = useLang();
  const toast = useToast();
  const [lang, setLang] = useState<LangCode>(ui);
  const [text, setText] = useState("");
  useEffect(() => {
    if (open) setLang(ui);
  }, [open, ui]);
  useEffect(() => {
    setText(reminderIn(lang, { name: customer.name, shop, amount }));
  }, [lang, customer.name, shop, amount]);
  const popular = POPULAR[lang];
  const others = Object.keys(CHANNELS).filter((c) => !popular.includes(c));
  const rtl = LANGUAGES.find((l) => l.code === lang)?.rtl;

  const send = async (id: string) => {
    const ch = CHANNELS[id]!;
    const url = ch.link(customer.phone, text);
    play("swoop");
    if (url) {
      window.open(url, "_blank", "noopener");
    } else {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        /* ignore */
      }
      toast(t("copied"));
      if (ch.open) window.location.href = ch.open;
    }
  };

  const Btn = ({ id, big }: { id: string; big?: boolean }) => {
    const ch = CHANNELS[id]!;
    return (
      <motion.button type="button" className={`channel ${big ? "big" : ""}`} whileTap={{ scale: 0.93 }} whileHover={{ y: -3 }} onClick={() => void send(id)}>
        <span className="glyph" style={{ background: ch.color }}>
          {ch.glyph}
        </span>
        {ch.name}
      </motion.button>
    );
  };

  return (
    <Sheet open={open} onClose={onClose} title={t("remindVia", { name: customer.name })}>
      <label className="al-field">
        <span>{t("messageLanguage")}</span>
        <select className="al-input" value={lang} onChange={(e) => setLang(e.target.value as LangCode)}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <motion.textarea
        key={lang}
        className="al-input reminder-text"
        dir={rtl ? "rtl" : "ltr"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
      />
      <div className="al-sub" style={{ margin: "14px 0 8px" }}>
        {t("popularHere")}
      </div>
      <div className="channels">
        {popular.map((id) => (
          <Btn key={id} id={id} big />
        ))}
      </div>
      <div className="al-sub" style={{ margin: "14px 0 8px" }}>
        {t("otherApps")}
      </div>
      <div className="channels">
        {others.map((id) => (
          <Btn key={id} id={id} />
        ))}
        <motion.button
          type="button"
          className="channel"
          whileTap={{ scale: 0.93 }}
          onClick={async () => {
            if (navigator.share) await navigator.share({ text }).catch(() => {});
            else {
              await navigator.clipboard.writeText(text).catch(() => {});
              toast(t("copied"));
            }
          }}
        >
          <span className="glyph" style={{ background: "#8a7fb5" }}>
            ⇪
          </span>
          {t("copyText")}
        </motion.button>
      </div>
    </Sheet>
  );
}

/* ---------------- activity ---------------- */
function ActivityScreen() {
  const t = useT();
  const ago = useAgo();
  const { entries } = useBalances();
  const customers = useCollection<Customer>("customers");
  const shop = useShop();
  const fmt = money(shop.currency);
  const names = new Map(customers.map((c) => [c.id, c.name]));
  const recent = [...entries].sort((a, b) => b.at - a.at).slice(0, 60);
  return (
    <>
      <h2 className="al-h2" style={{ marginTop: 4 }}>
        {t("everyWhisper")}
      </h2>
      {recent.length === 0 ? (
        <EmptyState title={t("silence")}>
          {t("silenceBody")}
          <div style={{ position: "relative", height: 100, marginTop: 10 }}>
            <Tombstone style={{ left: "calc(50% - 40px)", top: 0 }} />
          </div>
        </EmptyState>
      ) : (
        <StaggerList cols>
          {recent.map((e) => (
            <button key={e.id} className="ledger-line al-row" onClick={() => navigate(`/c/${e.customer}`)}>
              <span className={`kind ${e.kind}`}>{e.kind === "credit" ? "↑" : "↓"}</span>
              {e.photo && <EntryPhoto id={e.photo} />}
              <span className="al-grow">
                <span className="al-title">{names.get(e.customer) ?? "—"}</span>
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
  const t = useT();
  const shop = useShop();
  const { put } = useMutate();
  const toast = useToast();
  const [name, setName] = useState(shop.name);
  const [currency, setCurrency] = useState(shop.currency);
  return (
    <div className="al-split">
      <div className="al-aside">
        <h2 className="al-h2" style={{ marginTop: 4 }}>
          {t("crypt")}
        </h2>
        <form
          className="al-card"
          onSubmit={async (e) => {
            e.preventDefault();
            await put("settings", "shop", { name: name.trim() || "My shop", currency: currency.trim() || "$" });
            toast(t("saved"));
          }}
        >
          <label className="al-field">
            <span>{t("shopName")}</span>
            <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="al-field">
            <span>{t("currency")}</span>
            <input className="al-input" value={currency} onChange={(e) => setCurrency(e.target.value)} />
          </label>
          <button className="al-btn al-btn--primary al-btn--block">{t("save")}</button>
        </form>
      </div>
      <div>
        <div className="al-card crypt-row">
          <span>{t("language")}</span>
          <LanguagePicker title={t("language")} />
          <ThemeToggle />
          <SoundToggle />
        </div>
        <div className="al-card" style={{ marginTop: 12, display: "flex", gap: 12, alignItems: "center" }}>
          <Wisp mood="happy" size={56} />
          <div className="al-sub" style={{ whiteSpace: "normal" }}>
            {t("cryptNote")}
          </div>
        </div>
        <div className="crypt-graveyard">
          <Tombstone label="RIP" style={{ left: "8%", bottom: 0 }} size={70} />
          <Candle height={40} style={{ left: "34%", bottom: 0 }} />
          <Pumpkin size={60} style={{ left: "50%", bottom: 0 }} />
          <Tombstone label="IOU" style={{ left: "72%", bottom: 0 }} size={56} />
        </div>
      </div>
    </div>
  );
}
