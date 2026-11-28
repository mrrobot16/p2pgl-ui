import type { ReactNode } from "react";

import { AppFrame } from "@/components/layout/app-frame";

// Every page under /app (the old app's /all-apps) sits beside the All apps sub menu.
export default function AppPagesLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AppFrame>{children}</AppFrame>;
}
