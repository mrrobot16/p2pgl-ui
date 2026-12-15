import type { Metadata } from "next";

import { ByPayeeScreen } from "@/components/reports/by-payee-screen";

export const metadata: Metadata = {
  title: "By Payee"
};

export default function ByPayeePage() {
  return <ByPayeeScreen />;
}
