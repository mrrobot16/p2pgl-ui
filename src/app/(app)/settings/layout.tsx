import type { ReactNode } from "react";

import { SettingsFrame } from "@/components/layout/settings-frame";

// Every settings page sits beside the settings menu.
export default function SettingsLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <SettingsFrame>{children}</SettingsFrame>;
}
