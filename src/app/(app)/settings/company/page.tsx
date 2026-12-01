import type { Metadata } from "next";

import { CompanyScreen } from "@/components/company/company-screen";

export const metadata: Metadata = {
  title: "Company"
};

export default function CompanyPage() {
  return <CompanyScreen />;
}
