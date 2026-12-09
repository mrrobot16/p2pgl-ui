"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { SidePanel } from "@/components/ui/side-panel";
import { HOME_LABELS, STANDARD_PARTS, moved, type HomeItem, type HomePart } from "@/lib/home/home-settings";

type HomeCustomizeProperties = {
  parts: readonly HomePart[];
  /** Whether the key may use a part or something in one: what it may not isn't listed. */
  listed: (entry: HomePart | HomeItem) => boolean;
  onSave: (parts: readonly HomePart[]) => void;
  onClose: () => void;
};

type EntryRowProperties = { entry: HomePart | HomeItem; first: boolean; last: boolean; onShow: (shown: boolean) => void; onMove: (step: -1 | 1) => void };

function EntryRow({ entry, first, last, onShow, onMove }: EntryRowProperties) {
  const label = HOME_LABELS[entry.key];
  return (
    <div className={`flex items-center justify-between gap-3 py-1.5 ${"items" in entry ? "[&_label]:font-semibold" : ""}`}>
      <Checkbox id={`home-${entry.key}`} label={label} checked={entry.shown} onChange={(event) => onShow(event.target.checked)} />
      <span className="flex gap-1">
        {/* Not `disabled` at an end: the button keeps the focus when its last move lands there. */}
        <IconButton size="sm" icon={ArrowUp} label={`Move ${label} up`} aria-disabled={first} onClick={() => onMove(-1)} className={first ? "opacity-40" : undefined} />
        <IconButton size="sm" icon={ArrowDown} label={`Move ${label} down`} aria-disabled={last} onClick={() => onMove(1)} className={last ? "opacity-40" : undefined} />
      </span>
    </div>
  );
}

/** *Customize*: shows, hides and moves every part of Home (docs/parity/home.md). Nothing changes until *Save*. */
export function HomeCustomize({ parts: kept, listed, onSave, onClose }: HomeCustomizeProperties) {
  const [parts, setParts] = useState(kept);
  const changePart = (key: string, change: (part: HomePart) => HomePart) => setParts((current) => current.map((part) => (part.key === key ? change(part) : part)));
  const listedParts = parts.filter(listed);

  return (
    <SidePanel
      open
      onClose={onClose}
      title="Customize Home"
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={() => setParts(STANDARD_PARTS)}>
            Reset to standard
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onSave(parts)}>
            Save
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-[var(--color-text-primary)]">Choose what Home shows and in what order. This browser keeps your choices for this company.</p>
      <ul className="flex flex-col divide-y divide-[var(--color-divider-tertiary)]">
        {listedParts.map((part, partIndex) => {
          const items = part.items.filter(listed);
          return (
            <li key={part.key} className="py-2">
              <EntryRow
                entry={part}
                first={partIndex === 0}
                last={partIndex === listedParts.length - 1}
                onShow={(shown) => changePart(part.key, (current) => ({ ...current, shown }))}
                onMove={(step) => setParts((current) => moved(current, part.key, step, listed))}
              />
              {items.length > 0 ? (
                <ul aria-label={HOME_LABELS[part.key]} className={`ml-6 ${part.shown ? "" : "opacity-60"}`}>
                  {items.map((item, itemIndex) => (
                    <li key={item.key}>
                      <EntryRow
                        entry={item}
                        first={itemIndex === 0}
                        last={itemIndex === items.length - 1}
                        onShow={(shown) => changePart(part.key, (current) => ({ ...current, items: current.items.map((each) => (each.key === item.key ? { ...each, shown } : each)) }))}
                        onMove={(step) => changePart(part.key, (current) => ({ ...current, items: moved(current.items, item.key, step, listed) }))}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </SidePanel>
  );
}
