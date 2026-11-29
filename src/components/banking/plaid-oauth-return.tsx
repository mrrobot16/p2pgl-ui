"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { useBankActions } from "@/components/banking/use-bank-actions";
import { takeLinkSession } from "@/lib/banking/plaid-link";

/**
 * Where a bank's own login page (OAuth) sends the person back: the address
 * the node's `plaid.redirectUri` names. Plaid Link opens again on the link
 * token kept before it left, finishes, and the Bank transactions page
 * follows (docs/parity/banks.md).
 */
export function PlaidOAuthReturn() {
  const router = useRouter();
  const actions = useBankActions(() => undefined);
  // Once per visit: the kept token is taken by the first run.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const session = takeLinkSession();
    if (session === null) {
      router.replace("/app/banking");
      return;
    }
    void actions.finishLink(session.linkToken, session.itemId !== null).then(() => router.replace("/app/banking"));
  }, [actions, router]);

  return <p role="status">Loading…</p>;
}
