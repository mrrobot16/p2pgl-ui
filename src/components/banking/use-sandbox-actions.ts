"use client";

import { useToast } from "@/components/ui/toast/toast-context";
import type { ConnectedBank } from "@/lib/banking/banks";
import { useCompanies } from "@/lib/companies/use-companies";

/**
 * Bank Transactions' sandbox tools and webhooks (docs/parity/me.md): shown
 * only where `me` lists them, so their code and operations load on first
 * use (src/components/banking/sandbox-tools.ts), not with the page.
 */
export function useSandboxActions(onChanged: () => void) {
  const { active } = useCompanies();
  const { toast } = useToast();

  async function tools() {
    const { sandboxTools } = await import("@/components/banking/sandbox-tools");
    return sandboxTools({ active, toast, onChanged });
  }

  return {
    connectTestBank: async (): Promise<string | null> => (await tools()).connectTestBank(),
    sendTestUpdate: async (bank: ConnectedBank): Promise<void> => (await tools()).sendTestUpdate(bank),
    askForLogin: async (bank: ConnectedBank): Promise<void> => (await tools()).askForLogin(bank),
    sendUpdatesHere: async (): Promise<void> => (await tools()).sendUpdatesHere()
  };
}
