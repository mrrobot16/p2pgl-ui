"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { MeDocument, type MeQuery } from "@/graphql/generated/ledger/me";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { keyHolderFrom } from "@/lib/companies/key-holder";
import { forgetAllCompanies, rememberKeyHolder, useCompanies } from "@/lib/companies/use-companies";
import { useShownNavigation } from "@/lib/companies/use-key-holder";
import { sendLedgerRequests } from "@/lib/gl-node/use-ledger-query";
import { pageRefusal } from "@/lib/navigation/allowed-pages";

function signOut() {
  forgetAllCompanies();
  window.location.assign("/sign-in");
}

/** In place of a page while `me` is asked. */
function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-6 p-5">
      <Skeleton className="h-10 w-64 rounded" />
      <Skeleton className="h-4 w-full max-w-2xl rounded" />
      <Skeleton className="h-4 w-full max-w-xl rounded" />
    </div>
  );
}

/**
 * A signed-in page shows once `me` has said who the open company's key is
 * (docs/parity/me.md): asked here when the company has no answer kept
 * (after switching, or kept by an earlier version), and kept.
 */
export function KeyHolderGate({ children }: { children: ReactNode }) {
  const { active } = useCompanies();
  const [failure, setFailure] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active || active.keyHolder) return;
    const controller = new AbortController();
    sendLedgerRequests(active, [{ operation: MeDocument.toString(), variables: {} }], controller.signal)
      .then(([answer]) => rememberKeyHolder(active.identifier, keyHolderFrom((answer as MeQuery).me)))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setFailure(error ?? new Error("me failed"));
      });
    return () => controller.abort();
  }, [active, attempt]);

  if (!active) return null;

  if (!active.keyHolder) {
    if (failure === null) return <PageSkeleton />;
    return (
      <div role="alert" className="flex flex-col items-start gap-3 p-5 text-sm text-[var(--color-negative)]">
        {connectionErrorMessage(failure, active.nodeUrl)}
        <div className="flex gap-2">
          <RetryButton
            error={failure}
            onRetry={() => {
              setFailure(null);
              setAttempt((count) => count + 1);
            }}
          />
          <Button size="sm" variant="secondary" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

/**
 * Inside a page's frame (so its menu stays): a page the key may not open
 * says so, with the first page it can (docs/parity/me.md). With no company
 * open (the UI kit's samples), every page shows.
 */
export function PageGuard({ children }: { children: ReactNode }) {
  const { active } = useCompanies();
  const pathname = usePathname() ?? "/";
  const navigation = useShownNavigation();
  const refusal = active?.keyHolder ? pageRefusal(pathname, active.keyHolder.allowedFields) : null;
  if (refusal === null) return <>{children}</>;
  return (
    <div className="flex flex-col items-start gap-3 text-sm text-[var(--color-text-primary)]">
      <p role="alert">{refusal}</p>
      {navigation.firstPage ? (
        <Link href={navigation.firstPage.href} className="font-medium text-[var(--color-link-text)] hover:underline">
          {`Go to ${navigation.firstPage.label}`}
        </Link>
      ) : null}
    </div>
  );
}
