import type { Metadata } from "next";

import { CashFlowsScreen } from "@/components/reports/cash-flows-screen";

export const metadata: Metadata = {
  title: "Statement of Cash Flows"
};

export default function CashFlowsPage() {
  return <CashFlowsScreen />;
}
