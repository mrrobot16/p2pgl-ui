import type { Metadata } from "next";

import { PlaidOAuthReturn } from "@/components/banking/plaid-oauth-return";

export const metadata: Metadata = {
  title: "Bank Transactions"
};

// The return address a bank's own login page sends the person back to (the node's plaid.redirectUri).
export default function PlaidOAuthPage() {
  return <PlaidOAuthReturn />;
}
