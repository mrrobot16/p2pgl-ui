import type { Metadata } from "next";

import { PlDetailScreen } from "@/components/reports/pl-detail-screen";

export const metadata: Metadata = {
  title: "P&L Detail"
};

export default function PlDetailPage() {
  return <PlDetailScreen />;
}
