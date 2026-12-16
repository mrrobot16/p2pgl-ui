import type { Metadata } from "next";

import { ByProjectScreen } from "@/components/reports/by-project-screen";

export const metadata: Metadata = {
  title: "By Project"
};

export default function ByProjectPage() {
  return <ByProjectScreen />;
}
