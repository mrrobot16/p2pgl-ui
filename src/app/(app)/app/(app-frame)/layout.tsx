import type { ReactNode } from "react";

import { AppFrame } from "@/components/layout/app-frame";

// Every page in this group, under /app (the old app's /all-apps), sits beside the All apps sub menu;
// the reports, also under /app, have their own frame (app/reports/layout.tsx).
export default function AppPagesLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AppFrame>{children}</AppFrame>;
}
