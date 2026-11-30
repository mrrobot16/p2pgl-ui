import type { Metadata } from "next";

import { NodeCompaniesScreen } from "@/components/companies/node-companies-screen";

export const metadata: Metadata = {
  title: "Companies"
};

export default function NodeCompaniesPage() {
  return <NodeCompaniesScreen />;
}
