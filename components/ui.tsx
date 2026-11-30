"use client";

import { useEffect, useRef } from "react";
import type { Category, Person } from "@/lib/types";

const PATHS = {
  activity: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6",
  splits: "M9 6a6 6 0 1 0 0 12A6 6 0 1 0 9 6zM15 6a6 6 0 1 0 0 12A6 6 0 1 0 15 6z",
  insights: "M11 4a8 8 0 1 0 9 9h-9V4zM15 3a6 6 0 0 1 6 6h-6V3z",
  plus: "M12 5v14M5 12h14",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  close: "M6 6l12 12M18 6L6 18",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM16 16l5 5",
  reset: "M4 12a8 8 0 1 0 3-6.2M4 4v4h4",
  swap: "M4 8h14l-4-4M20 16H6l4 4",
  Food: "M4 12h16a8 8 0 0 1-16 0zM8 8c-1-2 1-2 0-4M12 8c-1-2 1-2 0-4M16 8c-1-2 1-2 0-4",
  Transport: "M5 16V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8H5zM5 11h14M8 16v3M16 16v3",
  Shopping: "M5 9h14l-1.5 11h-11L5 9zM9 9a3 4 0 0 1 6 0",
  Bills: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 9h6M9 13h4",
  Entertainment: "M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6zM14 7v10",
  Health: "M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z",
  Rent: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6",
  Investment: "M4 18l5-6 4 3 7-9M15 6h5v5",
  Other: "M5 12h.01M12 12h.01M19 12h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={name === "plus" || name === "Other" ? 2.6 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export const CATEGORY_COLOUR: Record<Category, string> = {
  Food: "#ff9e79", Transport: "#70c1ff", Shopping: "#ff8fb8", Bills: "#ffd08a", Entertainment: "#bb93f2",
  Health: "#8be3b4", Rent: "#8fa8f0", Investment: "#5bd6c8", Other: "#d5d8dc",
};

export function CategoryTile({ category }: { category: Category }) {
  const colour = CATEGORY_COLOUR[category];
  return (
    <span className="tile" style={{ color: colour, background: `${colour}26` }}>
      <Icon name={category} />
    </span>
  );
}

export function Avatar({ person, small }: { person: Person; small?: boolean }) {
  return (
    <span className={small ? "avatar small" : "avatar"} style={{ background: person.hue }} aria-hidden="true">
      {person.name.charAt(0)}
    </span>
  );
}

/** A bottom sheet on the native dialog, which traps focus and closes on Escape. */
export function Sheet({ label, onClose, head, foot, children }: {
  label: string;
  onClose: () => void;
  head: React.ReactNode;
  foot?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={label}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="sheet-head"><div className="handle" />{head}</div>
      <div className="sheet-body">{children}</div>
      {foot && <div className="sheet-foot">{foot}</div>}
    </dialog>
  );
}
