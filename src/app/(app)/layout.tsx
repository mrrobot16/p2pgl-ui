import type { ReactNode } from "react";

import { CompanyGate } from "@/components/companies/company-gate";
import { KeyHolderGate } from "@/components/companies/key-holder-gate";
import { AddressMemory } from "@/components/layout/address-memory";
import { AppShell } from "@/components/layout/app-shell";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { ToastProvider } from "@/components/ui/toast/toast-provider";

type AppGroupLayoutProperties = Readonly<{
  children: ReactNode;
}>;

// Every signed-in page: only with an active company (else to sign-in),
// inside the app shell, once `me` has said who its key is, with toasts and
// the confirm dialog available. The tab remembers how each page with
// filters was left (AddressMemory).
export default function AppGroupLayout({ children }: AppGroupLayoutProperties) {
  return (
    <ToastProvider>
      <CompanyGate>
        <AppShell>
          <KeyHolderGate>{children}</KeyHolderGate>
        </AppShell>
        <AddressMemory />
      </CompanyGate>
      <ConfirmDialogHost />
    </ToastProvider>
  );
}
