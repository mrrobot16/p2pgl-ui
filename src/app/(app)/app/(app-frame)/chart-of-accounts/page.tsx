import type { Metadata } from "next";

import { ChartOfAccountsScreen } from "@/components/accounts/chart-of-accounts-screen";

export const metadata: Metadata = {
  title: "Chart of Accounts"
};

export default function ChartOfAccountsPage() {
  return <ChartOfAccountsScreen />;
}
