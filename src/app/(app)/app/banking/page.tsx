import type { Metadata } from "next";

import { BankingScreen } from "@/components/banking/banking-screen";

export const metadata: Metadata = {
  title: "Bank Transactions"
};

export default function BankingPage() {
  return <BankingScreen />;
}
