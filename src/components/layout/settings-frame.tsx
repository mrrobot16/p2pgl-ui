"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { PageGuard } from "@/components/companies/key-holder-gate";
import { useShownNavigation } from "@/lib/companies/use-key-holder";

/**
 * The frame of every settings page, as the old app's: a left menu headed
 * *Settings*, its pages in groups (those the key may open), and the page
 * beside it.
 */
export function SettingsFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { settingsGroups } = useShownNavigation();
  return (
    <div className="flex h-full min-h-0">
      <aside className="flex h-full w-64 shrink-0 flex-col overflow-y-auto border-r border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] px-4 py-8">
        <p className="mb-6 px-2 text-xl font-semibold text-[var(--color-text-global)]">Settings</p>
        <nav aria-label="Settings" className="flex flex-col gap-6">
          {settingsGroups.map((group) => (
            <div key={group.identifier}>
              <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-icon-secondary)]">{group.label}</p>
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const active = pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${
                        active
                          ? "bg-[var(--color-action-passive-subtle-active)] text-[var(--color-text-global)]"
                          : "text-[var(--color-text-primary)] hover:bg-[var(--color-action-passive-subtle-hover)] hover:text-[var(--color-text-global)]"
                      }`}
                    >
                      <Icon className="h-4 w-4 text-[var(--color-icon-secondary)]" aria-hidden="true" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1 overflow-y-auto bg-[var(--color-container-background-primary)] p-5">
        <PageGuard>{children}</PageGuard>
      </div>
    </div>
  );
}
