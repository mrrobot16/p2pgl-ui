import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { CardMessage, HOME_LINK, HomeCard, Rounded } from "@/components/home/home-card";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { updatedText, type HomeBankAccount } from "@/lib/home/home-banks";
import type { Amounts } from "@/lib/money/amounts";
import { formatAmount } from "@/lib/money/format-amount";

type BankAccountsCardProperties = {
  accounts: readonly HomeBankAccount[] | null;
  /** Whether gl-node's balances are exact. */
  exact: boolean;
  stale: boolean;
  failure: { message: string; error: unknown; retry: () => void } | null;
};

/** A balance, one line per currency; a zero in the account's currency. */
function Balance({ amounts, zeroCurrency }: { amounts: Amounts; zeroCurrency: string | null }) {
  const shown = amounts.length > 0 ? amounts : [{ number: "0", currency: zeroCurrency ?? "" }];
  return (
    <span className="text-right tabular-nums text-[var(--color-text-global)]">
      {shown.map((amount, index) => (
        <span key={index} className="block">
          {formatAmount(amount)}
        </span>
      ))}
    </span>
  );
}

function AccountItem({ account, exact }: { account: HomeBankAccount; exact: boolean }) {
  const { bank } = account;
  const updated = bank ? updatedText(bank.updatedAt) : null;
  return (
    <li className="py-2.5 text-sm text-[var(--color-text-primary)] first:pt-0">
      <p className="truncate font-semibold text-[var(--color-text-global)]" title={account.label}>
        {account.label}
      </p>
      {bank && bank.balances.length > 0 ? (
        <div className="flex justify-between gap-3">
          <span>Bank balance</span>
          <Balance amounts={bank.balances} zeroCurrency={null} />
        </div>
      ) : null}
      <div className="flex justify-between gap-3">
        <span>
          In newGL
          <Rounded exact={exact} />
        </span>
        <Balance amounts={account.posted} zeroCurrency={account.zeroCurrency} />
      </div>
      {bank ? (
        <div className="flex justify-between gap-3 text-xs">
          <span className="text-[var(--color-icon-secondary)]">{bank.needsLogin ? "Needs you to log in again" : updated}</span>
          {bank.waiting ? (
            <Link href={`/app/banking?account=${encodeURIComponent(account.name)}`} aria-label={`${bank.waiting} to review in ${account.label}`} className="font-medium text-[var(--color-link-action)] hover:underline">
              {`${bank.waiting} to review`}
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** *Bank accounts*: each bank and card account's balance, the bank's beside the books', and what waits for review. */
export function BankAccountsCard({ accounts, exact, stale, failure }: BankAccountsCardProperties) {
  const router = useRouter();
  return (
    <HomeCard
      title="Bank accounts"
      note="As of today"
      loading={accounts === null}
      stale={stale}
      failure={failure}
      footer={
        accounts !== null && accounts.length > 0 ? (
          <DropdownMenu
            align="left"
            trigger={(attributes) => (
              <button type="button" {...attributes} className={`inline-flex items-center gap-1 ${HOME_LINK}`}>
                Go to registers
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            items={accounts.map((account) => ({ label: account.label, onSelect: () => router.push(`/app/register?account=${encodeURIComponent(account.name)}`) }))}
          />
        ) : (
          // Its line is kept, so the card's figures sit the same with or without it.
          <span className="block h-5" />
        )
      }
    >
      {accounts === null || accounts.length === 0 ? (
        <CardMessage>No bank accounts yet.</CardMessage>
      ) : (
        <ul aria-label="Bank accounts" tabIndex={0} className="min-h-0 flex-1 divide-y divide-[var(--color-divider-tertiary)] overflow-y-auto pr-1">
          {accounts.map((account) => (
            <AccountItem key={account.name} account={account} exact={exact} />
          ))}
        </ul>
      )}
    </HomeCard>
  );
}
