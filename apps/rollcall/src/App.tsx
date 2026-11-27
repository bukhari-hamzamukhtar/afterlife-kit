import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { loadSample } from "./sample";
import {
  CountUp,
  EmptyState,
  Fab,
  GhostModeBanner,
  PageTransition,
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
  SpaceSwitcher,
  ThemeToggle,
} from "@afterlife/kit";

/* ---------------- schema ---------------- */
type Batch = { name: string };
type Student = { name: string; batch: string; phone: string; fee: number };
type Status = "present" | "absent" | "late";
type Mark = { student: string; date: string; status: Status | "" };
type Fee = { student: string; month: string; paid: boolean; amount: number; at: number };

const CYCLE: (Status | "")[] = ["", "present", "absent", "late"];
const COLORS: Record<Status, string> = { present: "var(--present)", absent: "var(--absent)", late: "var(--late)" };

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthKey = (d: Date) => dayKey(d).slice(0, 7);
const fmtMoney = (n: number) => `$${n.toLocaleString("en-US")}`;

const Icon = {
  today: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4" />
    </svg>
  ),
  people: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.6 5.2" />
    </svg>
  ),
  coin: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </svg>
  ),
  back: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  ),
  check: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  ),
};

/* ---------------- shared hooks ---------------- */
function useBatchFilter() {
  const batches = useCollection<Batch>("batches");
  const [batch, setBatch] = useState<string>(() => {
    try {
      return localStorage.getItem("rollcall:batch") ?? "all";
    } catch {
      return "all";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("rollcall:batch", batch);
    } catch {
      /* ignore */
    }
  }, [batch]);
  return { batches, batch, setBatch };
}

function BatchChips({ batch, setBatch, batches }: ReturnType<typeof useBatchFilter>) {
  if (batches.length === 0) return null;
  const opts = [{ id: "all", name: "All" }, ...batches];
  return (
    <div className="chips" role="group" aria-label="Batch">
      {opts.map((b) => (
        <button key={b.id} className="chip" aria-pressed={batch === b.id} onClick={() => setBatch(b.id)}>
          {batch === b.id && <motion.span layoutId="chip-bg" className="chip-bg" transition={{ type: "spring", stiffness: 450, damping: 34 }} />}
          {b.name}
        </button>
      ))}
    </div>
  );
}

/* ---------------- app ---------------- */
export function App() {
  const route = useRoute();
  const studentParams = match("/s/:id", route);
  const tab = route.segments[0] === "students" ? "students" : route.segments[0] === "fees" ? "fees" : "today";
  return (
    <div className="al-shell">
      <header className="al-topbar">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="al-brand">Roll Call</h1>
          <SpaceSwitcher noun="school" />
        </div>
        <div className="al-topbar-actions">
          <ThemeToggle />
          <SyncPill />
        </div>
      </header>
      <GhostModeBanner />
      <PageTransition route={route}>
        {studentParams ? (
          <StudentScreen id={studentParams.id!} />
        ) : tab === "students" ? (
          <StudentsScreen />
        ) : tab === "fees" ? (
          <FeesScreen />
        ) : (
          <TodayScreen />
        )}
      </PageTransition>
      {!studentParams && (
        <TabBar
          active={tab}
          onSelect={(id) => navigate(id === "today" ? "/" : `/${id}`)}
          tabs={[
            { id: "today", label: "Roll call", icon: Icon.today },
            { id: "students", label: "Students", icon: Icon.people },
            { id: "fees", label: "Fees", icon: Icon.coin },
          ]}
        />
      )}
    </div>
  );
}

/* ---------------- today ---------------- */
function Ring({ value, total }: { value: number; total: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const k = total ? value / total : 0;
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" aria-label={`${value} of ${total} present`}>
      <circle cx="38" cy="38" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
      <motion.circle
        cx="38"
        cy="38"
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - k) }}
        transition={{ type: "spring", stiffness: 80, damping: 18 }}
        transform="rotate(-90 38 38)"
      />
      <text x="38" y="43" textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--ink)">
        {Math.round(k * 100)}%
      </text>
    </svg>
  );
}

function TodayScreen() {
  const [offset, setOffset] = useState(0);
  const date = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d;
  }, [offset]);
  const day = dayKey(date);
  const filter = useBatchFilter();
  const students = useCollection<Student>("students");
  const marks = useCollection<Mark>("attendance");
  const { put } = useMutate();
  const toast = useToast();
  const [adding, setAdding] = useState(false);

  const visible = students
    .filter((s) => filter.batch === "all" || s.batch === filter.batch)
    .sort((a, b) => a.name.localeCompare(b.name));
  const today = new Map(marks.filter((m) => m.date === day).map((m) => [m.student, m.status]));
  const count = (s: Status) => visible.filter((v) => today.get(v.id) === s).length;
  const present = count("present") + count("late");

  const mark = (student: string, status: Status | "") =>
    put("attendance", `${day}_${student}`, { student, date: day, status });

  const markAll = async () => {
    const todo = visible.filter((s) => !today.get(s.id));
    for (const s of todo) await mark(s.id, "present");
    toast(todo.length ? `${todo.length} marked present` : "Everyone is already marked");
  };

  const label =
    offset === 0 ? "Today" : offset === -1 ? "Yesterday" : date.toLocaleDateString(undefined, { weekday: "long" });

  return (
    <>
      <div className="day-head">
        <button className="al-iconbtn" aria-label="Previous day" onClick={() => setOffset((o) => o - 1)}>
          ‹
        </button>
        <div className="al-grow">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={day} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
              <div className="day-title">{label}</div>
              <div className="al-sub">{date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</div>
            </motion.div>
          </AnimatePresence>
        </div>
        <button className="al-iconbtn" aria-label="Next day" onClick={() => setOffset((o) => Math.min(0, o + 1))} disabled={offset === 0} style={{ opacity: offset === 0 ? 0.35 : 1 }}>
          ›
        </button>
      </div>

      <BatchChips {...filter} />

      <div className={visible.length > 0 ? "al-split" : undefined}>
      {visible.length > 0 && (
        <div className="summary al-aside">
          <Ring value={present} total={visible.length} />
          <div className="al-grow">
            <div className="counts">
              <div>
                <b>{count("present")}</b>present
              </div>
              <div>
                <b>{count("late")}</b>late
              </div>
              <div>
                <b>{count("absent")}</b>absent
              </div>
            </div>
            <button className="al-btn" style={{ marginTop: 10, minHeight: 38, fontSize: 14 }} onClick={markAll}>
              Mark the rest present
            </button>
          </div>
        </div>
      )}

      <div>
      {visible.length === 0 ? (
        <EmptyState title="An empty classroom">
          Add your students. Tap a name to mark them — it works with zero signal.
          <SampleButton />
        </EmptyState>
      ) : (
        <>
          <p className="al-sub" style={{ margin: "0 0 10px" }}>
            Tap to cycle: present → absent → late → clear
          </p>
          <div className="grid">
            {visible.map((s, i) => {
              const st = today.get(s.id) || "";
              return (
                <motion.button
                  key={s.id}
                  className="tile"
                  data-status={st}
                  aria-label={`${s.name}: ${st || "not marked"}`}
                  initial={{ opacity: 0, y: 16, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: Math.min(i * 0.025, 0.4), type: "spring", stiffness: 300, damping: 24 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => mark(s.id, CYCLE[(CYCLE.indexOf(st) + 1) % CYCLE.length]!)}
                >
                  <AnimatePresence initial={false}>
                    {st && (
                      <motion.span
                        key={st}
                        className="tile-fill"
                        style={{ background: COLORS[st] }}
                        initial={{ clipPath: "circle(0% at 50% 60%)" }}
                        animate={{ clipPath: "circle(120% at 50% 60%)" }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                      />
                    )}
                  </AnimatePresence>
                  <span className="tile-mark">
                    {st === "present" ? Icon.check : st === "absent" ? "✕" : st === "late" ? "⏱" : <Wisp mood="sleepy" size={26} followPointer={false} />}
                  </span>
                  <span className="tile-name">{s.name}</span>
                  <span className="tile-status">{st || "—"}</span>
                </motion.button>
              );
            })}
          </div>
        </>
      )}
      </div>
      </div>

      <Fab onClick={() => setAdding(true)}>+ Student</Fab>
      <AddStudent open={adding} onClose={() => setAdding(false)} defaultBatch={filter.batch} />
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
        toast("A class has been summoned");
      }}
    >
      {busy ? "Summoning…" : "Try it with a sample class"}
    </button>
  );
}

function AddStudent({ open, onClose, defaultBatch }: { open: boolean; onClose: () => void; defaultBatch: string }) {
  const batches = useCollection<Batch>("batches");
  const { put } = useMutate();
  const toast = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [fee, setFee] = useState("120");
  const [batch, setBatch] = useState("");
  const [newBatch, setNewBatch] = useState("");

  useEffect(() => {
    if (open) setBatch(defaultBatch !== "all" ? defaultBatch : batches[0]?.id ?? "");
  }, [open, defaultBatch, batches]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    let b = batch;
    if (newBatch.trim()) {
      b = newId();
      await put("batches", b, { name: newBatch.trim() });
    }
    await put("students", newId(), { name: name.trim(), phone: phone.trim(), batch: b, fee: Math.max(0, Number(fee) || 0) });
    toast(`${name.trim()} joined the roll`);
    setName("");
    setPhone("");
    setNewBatch("");
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="New student">
      <form onSubmit={save}>
        <label className="al-field">
          <span>Name</span>
          <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </label>
        <label className="al-field">
          <span>Batch / class</span>
          {batches.length > 0 && (
            <select className="al-input" value={newBatch ? "" : batch} onChange={(e) => setBatch(e.target.value)} disabled={!!newBatch}>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <input className="al-input" value={newBatch} onChange={(e) => setNewBatch(e.target.value)} placeholder={batches.length ? "…or type a new batch" : "e.g. Grade 9 Maths, 5pm"} required={batches.length === 0} />
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label className="al-field">
            <span>Monthly fee ($)</span>
            <input className="al-input" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ""))} />
          </label>
          <label className="al-field">
            <span>Parent phone</span>
            <input className="al-input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
        </div>
        <button className="al-btn al-btn--primary al-btn--block">Add student</button>
      </form>
    </Sheet>
  );
}

/* ---------------- students ---------------- */
function useStats() {
  const marks = useCollection<Mark>("attendance");
  const fees = useCollection<Fee>("fees");
  return useMemo(() => {
    const since = dayKey(new Date(Date.now() - 30 * 86400000));
    const att = new Map<string, { p: number; n: number }>();
    for (const m of marks) {
      if (!m.status || m.date < since) continue;
      const a = att.get(m.student) ?? { p: 0, n: 0 };
      a.n++;
      if (m.status !== "absent") a.p++;
      att.set(m.student, a);
    }
    const month = monthKey(new Date());
    const paid = new Set(fees.filter((f) => f.month === month && f.paid).map((f) => f.student));
    return { att, paid, marks, fees };
  }, [marks, fees]);
}

function StudentsScreen() {
  const filter = useBatchFilter();
  const students = useCollection<Student>("students");
  const { att, paid } = useStats();
  const batchName = new Map(filter.batches.map((b) => [b.id, b.name]));
  const list = students
    .filter((s) => filter.batch === "all" || s.batch === filter.batch)
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <h2 className="al-h2" style={{ marginTop: 4 }}>
        The register
      </h2>
      <BatchChips {...filter} />
      {list.length === 0 ? (
        <EmptyState title="No students yet">Add them from the Roll call tab.</EmptyState>
      ) : (
        <StaggerList>
          {list.map((s) => {
            const a = att.get(s.id);
            const pct = a && a.n ? Math.round((a.p / a.n) * 100) : null;
            return (
              <button key={s.id} className="al-row" onClick={() => navigate(`/s/${s.id}`)}>
                <span className="al-avatar">{s.name.slice(0, 1).toUpperCase()}</span>
                <span className="al-grow">
                  <span className="al-title">{s.name}</span>
                  <span className="al-sub">
                    {batchName.get(s.batch) ?? "No batch"} · {pct === null ? "no attendance yet" : `${pct}% attendance (30d)`}
                  </span>
                </span>
                {paid.has(s.id) ? <span className="paid-badge">Paid</span> : <span className="unpaid-badge">Unpaid</span>}
              </button>
            );
          })}
        </StaggerList>
      )}
    </>
  );
}

function StudentScreen({ id }: { id: string }) {
  const s = useDoc<Student>("students", id);
  const { marks, fees } = useStats();
  const { put, remove } = useMutate();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  if (!s)
    return (
      <EmptyState title="This student has vanished" mood="error">
        <button className="al-btn" style={{ marginTop: 12 }} onClick={() => navigate("/students")}>
          Back
        </button>
      </EmptyState>
    );

  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const byDay = new Map(marks.filter((m) => m.student === id).map((m) => [m.date, m.status]));
  const months = Array.from({ length: 6 }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
  const feeBy = new Map(fees.filter((f) => f.student === id).map((f) => [f.month, f]));

  return (
    <>
      <button className="back" onClick={() => navigate("/students")}>
        {Icon.back} Students
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 14, margin: "6px 0 4px" }}>
        <span className="al-avatar" style={{ width: 56, height: 56, fontSize: 22, borderRadius: 18 }}>
          {s.name.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <div className="day-title">{s.name}</div>
          <div className="al-sub">
            {fmtMoney(s.fee)} / month{s.phone ? ` · ${s.phone}` : ""}
          </div>
        </div>
      </div>

      <h2 className="al-h2">{now.toLocaleDateString(undefined, { month: "long" })}</h2>
      <div className="al-card">
        <div className="cal" aria-label="Attendance this month">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <span key={`h${i}`} style={{ background: "none" }}>
              {d}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`l${i}`} style={{ background: "none" }} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const k = dayKey(new Date(now.getFullYear(), now.getMonth(), i + 1));
            const st = byDay.get(k) || "";
            return (
              <motion.span key={k} className={st} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.012 }} title={`${k}: ${st || "not marked"}`}>
                {i + 1}
              </motion.span>
            );
          })}
        </div>
      </div>

      <h2 className="al-h2">Fees</h2>
      <StaggerList>
        {months.map((m) => {
          const f = feeBy.get(m);
          const paid = !!f?.paid;
          const label = new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
          return (
            <div key={m} className="al-row fee-row" style={{ cursor: "default" }}>
              <span className="al-grow">
                <span className="al-title">{label}</span>
                <span className="al-sub">{paid ? `paid ${new Date(f!.at).toLocaleDateString()}` : fmtMoney(s.fee)}</span>
              </span>
              <motion.button
                whileTap={{ scale: 0.9 }}
                className={paid ? "paid-badge" : "unpaid-badge"}
                style={{ border: 0, cursor: "pointer", minHeight: 34 }}
                onClick={async () => {
                  await put("fees", `${m}_${id}`, { student: id, month: m, paid: !paid, amount: s.fee, at: Date.now() });
                  toast(paid ? `${label} marked unpaid` : `${label} fee collected`, paid ? "idle" : "happy");
                }}
              >
                {paid ? "Paid ✓" : "Mark paid"}
              </motion.button>
            </div>
          );
        })}
      </StaggerList>

      <div style={{ marginTop: 26 }}>
        {confirm ? (
          <div className="al-card" style={{ display: "grid", gap: 10 }}>
            Remove {s.name} from the register?
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <button className="al-btn" onClick={() => setConfirm(false)}>
                Keep
              </button>
              <button
                className="al-btn al-btn--danger"
                onClick={async () => {
                  await remove("students", id);
                  toast(`${s.name} has left the building`, "idle");
                  navigate("/students");
                }}
              >
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button className="al-btn al-btn--ghost al-btn--block al-muted" onClick={() => setConfirm(true)}>
            Remove student
          </button>
        )}
      </div>
    </>
  );
}

/* ---------------- fees ---------------- */
function FeesScreen() {
  const filter = useBatchFilter();
  const students = useCollection<Student>("students");
  const { fees } = useStats();
  const { put } = useMutate();
  const toast = useToast();
  const [offset, setOffset] = useState(0);
  const d = new Date();
  d.setMonth(d.getMonth() + offset, 1);
  const month = monthKey(d);
  const list = students.filter((s) => filter.batch === "all" || s.batch === filter.batch);
  const paidSet = new Set(fees.filter((f) => f.month === month && f.paid).map((f) => f.student));
  const expected = list.reduce((a, s) => a + s.fee, 0);
  const collected = list.filter((s) => paidSet.has(s.id)).reduce((a, s) => a + s.fee, 0);
  const unpaid = list.filter((s) => !paidSet.has(s.id)).sort((a, b) => a.name.localeCompare(b.name));
  const paid = list.filter((s) => paidSet.has(s.id));

  return (
    <>
      <div className="day-head">
        <button className="al-iconbtn" aria-label="Previous month" onClick={() => setOffset((o) => o - 1)}>
          ‹
        </button>
        <div className="al-grow">
          <div className="day-title">{d.toLocaleDateString(undefined, { month: "long" })}</div>
          <div className="al-sub">{d.getFullYear()}</div>
        </div>
        <button className="al-iconbtn" aria-label="Next month" onClick={() => setOffset((o) => Math.min(0, o + 1))} style={{ opacity: offset === 0 ? 0.35 : 1 }}>
          ›
        </button>
      </div>
      <BatchChips {...filter} />
      <div className="summary" style={{ display: "block" }}>
        <div className="al-sub">Collected</div>
        <div style={{ fontSize: 34, fontWeight: 800, margin: "2px 0 10px" }}>
          <CountUp value={collected} format={fmtMoney} />
          <span className="al-sub" style={{ fontSize: 15, fontWeight: 600 }}>
            {" "}
            of {fmtMoney(expected)}
          </span>
        </div>
        <div className="progress">
          <motion.div initial={{ width: 0 }} animate={{ width: `${expected ? (collected / expected) * 100 : 0}%` }} transition={{ type: "spring", stiffness: 70, damping: 18 }} />
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState title="No fees to haunt anyone for">Add students first.</EmptyState>
      ) : unpaid.length === 0 ? (
        <EmptyState title="Everyone has paid" mood="happy">
          Not a single ghost of a debt this month.
        </EmptyState>
      ) : (
        <>
          <h2 className="al-h2">Still owing · {unpaid.length}</h2>
          <StaggerList>
            {unpaid.map((s) => (
              <div key={s.id} className="al-row fee-row" style={{ cursor: "default" }}>
                <span className="al-avatar">{s.name.slice(0, 1).toUpperCase()}</span>
                <span className="al-grow">
                  <span className="al-title">{s.name}</span>
                  <span className="al-sub">{fmtMoney(s.fee)}</span>
                </span>
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  className="al-btn al-btn--primary"
                  style={{ minHeight: 40 }}
                  onClick={async () => {
                    await put("fees", `${month}_${s.id}`, { student: s.id, month, paid: true, amount: s.fee, at: Date.now() });
                    toast(`${s.name} paid ${fmtMoney(s.fee)}`);
                  }}
                >
                  Paid
                </motion.button>
              </div>
            ))}
          </StaggerList>
        </>
      )}
      {paid.length > 0 && (
        <>
          <h2 className="al-h2">Paid · {paid.length}</h2>
          <p className="al-sub">{paid.map((s) => s.name).join(", ")}</p>
        </>
      )}
    </>
  );
}
