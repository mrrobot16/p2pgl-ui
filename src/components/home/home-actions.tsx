import { BookOpen, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";

import { RememberedLink } from "@/components/layout/remembered-link";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { useShownNavigation } from "@/lib/companies/use-key-holder";
import { HOME_LABELS, type HomeActionKey } from "@/lib/home/home-settings";
import { accountTitle } from "@/lib/transactions/transaction-rows";
import type { AccountNames } from "@/lib/accounts/account-display";

const NEW_ACCOUNT_ADDRESS = "/app/chart-of-accounts?new=account";

const PILL = "border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)] transition-colors hover:bg-[var(--color-action-passive-subtle-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--override-focus)] focus-visible:ring-offset-1";
const ACTION = `inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm text-[var(--color-text-primary)] hover:text-[var(--color-text-global)] disabled:cursor-not-allowed disabled:opacity-60 ${PILL}`;

function Shortcut({ label, href, icon: Icon }: { label: string; href: string; icon: ComponentType<{ className?: string }> }) {
  return (
    <RememberedLink href={href} className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-[var(--color-text-global)] ${PILL}`}>
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-container-background-accent)] text-[var(--color-link-action)]">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      {label}
    </RememberedLink>
  );
}

/** The old app's row of pills: Reports, and each group of pages, opened on its first page. */
export function HomeShortcuts() {
  const { railLinks, categories } = useShownNavigation();
  const reports = railLinks.find((link) => link.identifier === "reports");
  return (
    <nav aria-label="Shortcuts" className="flex flex-wrap items-center justify-center gap-3">
      {reports ? <Shortcut label={reports.label} href={reports.href} icon={BookOpen} /> : null}
      {categories.map((category) => (
        <Shortcut key={category.identifier} label={category.label} href={category.items[0].href} icon={category.icon} />
      ))}
    </nav>
  );
}

type HomeCreateActionsProperties = {
  actions: readonly HomeActionKey[];
  /** The accounts whose register takes the entry; null until they're read. */
  accountsFor: (action: "expense" | "deposit" | "check") => readonly string[] | null;
  /** The names the accounts show, as typed. */
  names: AccountNames;
  canAddAccount: boolean;
};

/** *Create actions*: an expense, a deposit or a check starts in a register, asking which when there are several. */
export function HomeCreateActions({ actions, accountsFor, names, canAddAccount }: HomeCreateActionsProperties) {
  const router = useRouter();

  function registerAction(action: "expense" | "deposit" | "check") {
    const label = HOME_LABELS[action];
    const accounts = accountsFor(action);
    const open = (account: string) => router.push(`/app/register?account=${encodeURIComponent(account)}&new=${action}`);
    if (accounts === null || accounts.length === 1) {
      return (
        <button type="button" disabled={accounts === null} onClick={() => accounts !== null && open(accounts[0])} className={ACTION}>
          {label}
        </button>
      );
    }
    // With no account to enter it in, the first step is making one.
    if (accounts.length === 0 && !canAddAccount) return null;
    const items = accounts.length === 0 ? [{ label: "Add a bank account first", onSelect: () => router.push(NEW_ACCOUNT_ADDRESS) }] : accounts.map((account) => ({ label: accountTitle(account, names), onSelect: () => open(account) }));
    return (
      <DropdownMenu
        align="left"
        trigger={(attributes) => (
          <button type="button" {...attributes} className={ACTION}>
            {label}
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        items={items}
      />
    );
  }

  return (
    <div role="group" aria-label="Create actions" className="flex flex-wrap items-center gap-2">
      <p className="mr-2 text-sm font-semibold text-[var(--color-text-global)]">Create actions</p>
      {actions.map((action) => (
        <span key={action} className="contents">
          {action === "journal-entry" || action === "account" ? (
            <button type="button" onClick={() => router.push(action === "account" ? NEW_ACCOUNT_ADDRESS : "/app/journal")} className={ACTION}>
              {HOME_LABELS[action]}
            </button>
          ) : (
            registerAction(action)
          )}
        </span>
      ))}
    </div>
  );
}
