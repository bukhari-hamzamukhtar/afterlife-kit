import { useEffect, useRef, useState, useLayoutEffect, type ReactNode, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "motion/react";

export interface TourStep {
  id: string;
  title: string;
  body: ReactNode;
  target?: string; // CSS selector of the control this card explains
  before?: () => void; // runs once when the step opens, e.g. navigate to a tab
}

export interface TourProps {
  steps: TourStep[];
  open: boolean;
  onClose: (how: "done" | "skipped") => void;
  labels?: { next?: string; back?: string; skip?: string; done?: string };
}

export function Tour(p: TourProps): ReactNode {
  const { steps, open, onClose, labels } = p;
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);
  const [targetMissing, setTargetMissing] = useState(false);
  const [innerWidth, setInnerWidth] = useState(typeof window !== "undefined" ? window.innerWidth : 0);
  const [innerHeight, setInnerHeight] = useState(typeof window !== "undefined" ? window.innerHeight : 0);
  const cardRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion() ?? false;

  // Reset to first step when opening
  useEffect(() => {
    if (open) {
      setStepIndex(0);
      setTargetRect(null);
      setTargetMissing(false);
    }
  }, [open]);

  // Reset target when stepIndex changes so every step searches for its own target
  useEffect(() => {
    if (open) {
      setTargetRect(null);
      setTargetMissing(false);
    }
  }, [open, stepIndex]);

  // Poll for target element
  useEffect(() => {
    if (!open || !steps[stepIndex]?.target || targetRect) {
      return;
    }

    const targetSelector = steps[stepIndex]!.target!;
    let attempts = 0;
    const maxAttempts = 15; // 1500ms / 100ms
    const interval = setInterval(() => {
      attempts++;
      const el = document.querySelector(targetSelector);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setTargetRect({
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          });
          el.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
          clearInterval(interval);
        }
      }
      if (attempts >= maxAttempts) {
        setTargetMissing(true);
        clearInterval(interval);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [open, steps, stepIndex, targetRect, reduceMotion]);

  // Track target movement with requestAnimationFrame
  useEffect(() => {
    if (!open || !targetRect || !steps[stepIndex]?.target) {
      return;
    }

    let raf = 0;
    let lastRect = targetRect;

    const track = () => {
      const el = document.querySelector(steps[stepIndex]!.target!);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (Math.abs(rect.left - lastRect.x) > 1 || Math.abs(rect.top - lastRect.y) > 1) {
          setTargetRect({
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          });
          lastRect = { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
        }
      }
      raf = requestAnimationFrame(track);
    };

    raf = requestAnimationFrame(track);
    return () => cancelAnimationFrame(raf);
  }, [open, targetRect, steps, stepIndex]);

  // Measure card height
  useLayoutEffect(() => {
    if (!open || !cardRef.current) {
      return;
    }

    const rect = cardRef.current.getBoundingClientRect();
    setCardSize({ width: rect.width, height: rect.height });
  }, [open, stepIndex, targetRect, targetMissing]);

  // Run before callback when step opens
  useEffect(() => {
    if (open && steps[stepIndex]?.before) {
      steps[stepIndex].before();
    }
  }, [open, stepIndex, steps]);

  // Keyboard handling
  useEffect(() => {
    if (!open) {
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose("skipped");
      } else if (e.key === "ArrowRight" || (e.key === "Enter" && (e.target as HTMLElement).tagName !== "BUTTON")) {
        if (stepIndex < steps.length - 1) {
          setStepIndex((s) => s + 1);
        } else {
          onClose("done");
        }
      } else if (e.key === "ArrowLeft") {
        if (stepIndex > 0) {
          setStepIndex((s) => s - 1);
        }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, stepIndex, steps.length, onClose]);

  // Focus primary button on step change
  useEffect(() => {
    if (!open) {
      return;
    }
    // Focus will be set in the render when the component mounts
    const timer = setTimeout(() => {
      const btn = document.querySelector(".al-tour-primary") as HTMLButtonElement | null;
      btn?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [open, stepIndex]);

  // Window resize listener while tour is open
  useEffect(() => {
    if (!open) {
      return;
    }

    const onResize = () => {
      setInnerWidth(window.innerWidth);
      setInnerHeight(window.innerHeight);
    };

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  // Calculate card position
  let cardLeft = 16;
  let cardTop = (innerHeight - 200) / 2; // default

  if (cardSize && targetRect) {
    const W = Math.min(340, innerWidth - 32);
    const H = cardSize.height;

    // Horizontal: center over target
    cardLeft = Math.max(16, Math.min(innerWidth - W - 16, targetRect.x + targetRect.width / 2 - W / 2));

    // Below target when it fits
    const belowY = targetRect.y + targetRect.height + 8 + 12;
    const aboveY = Math.max(16, targetRect.y - 8 - 12 - H);

    if (belowY + H <= innerHeight - 16) {
      cardTop = belowY;
    } else {
      cardTop = aboveY;
    }
  } else if (cardSize) {
    const W = Math.min(340, innerWidth - 32);
    const H = cardSize.height;
    // When there is no target rect, centre the card horizontally as well
    cardLeft = (innerWidth - W) / 2;
    cardTop = (innerHeight - H) / 2;
  }

  const currentStep = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  if (!open || steps.length === 0) {
    return null;
  }

  const nextLabel = labels?.next ?? "Next";
  const backLabel = labels?.back ?? "Back";
  const skipLabel = labels?.skip ?? "Skip all";
  const doneLabel = labels?.done ?? "Done";

  return createPortal(
    <motion.div
      className="al-tour"
      role="dialog"
      aria-modal="true"
      aria-labelledby="al-tour-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* Render shade whenever there is no hole (no target or targetMissing) */}
      {(!targetRect || targetMissing) && <div className="al-tour-shade" />}
      {targetRect && (
        <div
          className="al-tour-hole"
          style={{
            top: targetRect.y - 8,
            left: targetRect.x - 8,
            width: targetRect.width + 16,
            height: targetRect.height + 16,
          }}
        />
      )}
      <div
        className="al-tour-card"
        ref={cardRef}
        style={{
          top: cardTop,
          left: cardLeft,
        }}
      >
        <div className="al-tour-step">{stepIndex + 1} / {steps.length}</div>
        <h3 id="al-tour-title">{currentStep?.title}</h3>
        <div className="al-tour-body">{currentStep?.body}</div>
        <div className="al-tour-actions">
          <button className="al-tour-skip" onClick={() => onClose("skipped")}>
            {skipLabel}
          </button>
          <span className="al-grow" />
          {stepIndex > 0 && (
            <button className="al-btn" onClick={() => setStepIndex((s) => s - 1)}>
              {backLabel}
            </button>
          )}
          <button
            className="al-btn al-btn--primary al-tour-primary"
            onClick={() => {
              if (isLast) {
                onClose("done");
              } else {
                setStepIndex((s) => s + 1);
              }
            }}
          >
            {isLast ? doneLabel : nextLabel}
          </button>
        </div>
        <div className="al-tour-dots">
          {steps.map((_, i) => (
            <i key={i} className={i === stepIndex ? "on" : ""} />
          ))}
        </div>
      </div>
    </motion.div>,
    document.body,
  );
}