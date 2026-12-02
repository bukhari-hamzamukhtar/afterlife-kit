import { motion } from "motion/react";
import { useState } from "react";
import { useSpaces } from "./provider";
import { Sheet, useToast } from "./ui";
import type { ReactNode } from "react";

export interface SpaceAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
}

export interface SpaceSwitcherProps {
  /** What a space is called in this app, e.g. "shop" or "school". */
  noun: string;
  /** Shown in the header under the app title. Defaults to the current space's name. */
  label?: string;
  /** Actions to show first in the sheet, as full-width buttons. */
  actions?: SpaceAction[];
  /** SpaceId -> short badge text, e.g. "practice" */
  badges?: Record<string, string>;
}

/** Header subtitle that opens a sheet to switch between, create and rename spaces. */
export function SpaceSwitcher({ noun, label, actions, badges }: SpaceSwitcherProps) {
  const { spaces, current, switchTo, create, rename, remove } = useSpaces();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const currentName = label ?? spaces.find((s) => s.id === current)?.name ?? `My ${noun}`;
  const Noun = noun[0]!.toUpperCase() + noun.slice(1);

  const handleSpaceAction = (action: SpaceAction) => {
    setOpen(false);
    action.onClick();
  };

  const handleDelete = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = (id: string) => {
    remove(id);
    const name = spaces.find((s) => s.id === id)?.name ?? "This space";
    toast(`Deleted ${name}`, "idle");
    setDeleteConfirmId(null);
    setOpen(false);
  };

  const cancelDelete = () => {
    setDeleteConfirmId(null);
  };

  return (
    <>
      <div className="al-space">
        <button className="al-space-name" onClick={() => setOpen(true)} aria-label={`Current ${noun}: ${currentName}. Switch ${noun}`}>
          {currentName}
        </button>
        <button
          className="al-space-plus"
          data-tour="spaces"
          aria-label={`Your ${noun}s: switch, add, delete or practice`}
          onClick={() => setOpen(true)}
        >
          +
        </button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Your ${noun}s`}>
        <p className="al-sub" style={{ marginTop: -6 }}>
          Each {noun} keeps its own records and its own sync link. Switching is instant and works offline.
        </p>
        {actions && actions.length > 0 && (
          <div className="al-space-actions">
            {actions.map((action, i) => (
              <button
                key={i}
                className="al-btn al-btn--block al-space-action"
                onClick={() => handleSpaceAction(action)}
              >
                {action.icon && <span className="al-space-action-icon">{action.icon}</span>}
                {action.label}
              </button>
            ))}
          </div>
        )}
        <ul className="al-list" style={{ margin: "14px 0" }}>
          {spaces.map((s, i) => {
            if (deleteConfirmId === s.id) {
              return (
                <motion.li key={s.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
                  <div className="al-confirm">
                    Delete {s.name} from this phone?
                    <div className="al-row" style={{ gap: 8, marginTop: 12 }}>
                      <button
                        className="al-btn al-btn--danger"
                        onClick={() => confirmDelete(s.id)}
                      >
                        Delete
                      </button>
                      <button className="al-btn" onClick={cancelDelete}>
                        Cancel
                      </button>
                    </div>
                  </div>
                </motion.li>
              );
            }
            return (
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
                        <span className="al-sub">
                          {s.id === current ? "Open now" : "Tap to open"}
                          {badges?.[s.id] && <span className="al-badge">{badges[s.id]}</span>}
                        </span>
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
                    <button
                      className="al-iconbtn"
                      aria-label={`Delete ${s.name}`}
                      onClick={() => handleDelete(s.id)}
                    >
                      🗑
                    </button>
                  </div>
                )}
              </motion.li>
            );
          })}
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
