import type { ReactNode } from "react";

import { PageGuard } from "@/components/companies/key-holder-gate";

// Reports have no frame of their own: the key's check sits around them.
export default function ReportsLayout({ children }: { children: ReactNode }) {
  return <PageGuard>{children}</PageGuard>;
}
