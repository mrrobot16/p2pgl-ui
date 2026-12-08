import type { ReactNode } from "react";

const ROW = "grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] items-center gap-4 border-t border-[var(--color-divider-tertiary)] px-6 py-5";

/** A row of a Settings › Company card: what it is, its value, and what can be done with it. */
export function InfoRow({ label, children, action }: { label: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={ROW}>
      <dt className="text-sm font-semibold text-[var(--color-text-global)]">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-[var(--color-text-primary)]">{children}</dd>
      <div className="justify-self-end">{action}</div>
    </div>
  );
}
