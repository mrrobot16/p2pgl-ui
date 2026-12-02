import type { Metadata } from "next";

import { ProfitAndLossScreen } from "@/components/reports/profit-and-loss-screen";

export const metadata: Metadata = {
  title: "Profit and Loss"
};

export default function ProfitAndLossPage() {
  return <ProfitAndLossScreen />;
}
