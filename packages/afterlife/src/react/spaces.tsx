import { motion } from "motion/react";
import { useState } from "react";
import { useSpaces } from "./provider";
import { Sheet, useToast } from "./ui";

export interface SpaceSwitcherProps {
  /** What a space is called in this app, e.g. "shop" or "school". */
  noun: string;
  /** Shown in the header under the app title. Defaults to the current space's name. */
  label?: string;
}

/** Header subtitle that opens a sheet to switch between, create and rename spaces. */
export function SpaceSwitcher({ noun, label }: SpaceSwitcherProps) {
  const { spaces, current, switchTo, create, rename } = useSpaces();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const currentName = label ?? spaces.find((s) => s.id === current)?.name ?? `My ${noun}`;
  const Noun = noun[0]!.toUpperCase() + noun.slice(1);

  return (
    <>
      <button className="al-space-btn" onClick={() => setOpen(true)} aria-label={`Current ${noun}: ${currentName}. Switch ${noun}`}>
        <span>{currentName}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Your ${noun}s`}>
        <p className="al-sub" style={{ marginTop: -6 }}>
          Each {noun} keeps its own records and its own sync link. Switching is instant and works offline.
        </p>
        <ul className="al-list" style={{ margin: "14px 0" }}>
          {spaces.map((s, i) => (
            <motion.li key={s.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
              {editing === s.id ? (
                <form
                  className="al-row"
                  style={{ cursor: "default" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    rename(s.id, editName);
                    setEditing(null);
                  }}
                >
                  <input className="al-input" value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus aria-label={`${Noun} name`} />
                  <button className="al-btn al-btn--primary">Save</button>
                </form>
              ) : (
                <div className="al-row" style={{ cursor: "default" }}>
                  <button
                    className="al-space-pick"
                    onClick={() => {
                      switchTo(s.id);
                      setOpen(false);
                      if (s.id !== current) toast(`Opened ${s.name}`, "happy");
                    }}
                  >
                    <span className="al-avatar">{s.name.slice(0, 1).toUpperCase()}</span>
                    <span className="al-grow">
                      <span className="al-title">{s.name}</span>
                      <span className="al-sub">{s.id === current ? "Open now" : "Tap to open"}</span>
                    </span>
                    {s.id === current && <span className="al-check" aria-hidden>✓</span>}
                  </button>
                  <button
                    className="al-iconbtn"
                    aria-label={`Rename ${s.name}`}
                    onClick={() => {
                      setEditing(s.id);
                      setEditName(s.name);
                    }}
                  >
                    ✎
                  </button>
                </div>
              )}
            </motion.li>
          ))}
        </ul>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            create(newName);
            toast(`${newName.trim()} is open for business`, "happy");
            setNewName("");
            setOpen(false);
          }}
          style={{ display: "flex", gap: 10 }}
        >
          <input className="al-input" placeholder={`New ${noun} name`} value={newName} onChange={(e) => setNewName(e.target.value)} aria-label={`New ${noun} name`} />
          <button className="al-btn al-btn--primary" style={{ flex: "none" }}>
            Add {noun}
          </button>
        </form>
      </Sheet>
    </>
  );
}
