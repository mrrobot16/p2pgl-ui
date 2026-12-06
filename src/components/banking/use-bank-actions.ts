"use client";

import { useEffect } from "react";

import type { SavedMappings } from "@/components/banking/bank-actions";
import { useToast } from "@/components/ui/toast/toast-context";
import type { ConnectedBank, MappingDraft } from "@/lib/banking/banks";
import { useCompanies } from "@/lib/companies/use-companies";

// The actions' code and operations (bank-actions.ts): out of the page's first load, fetched once.
const loadBankActions = () => import("@/components/banking/bank-actions").then((loaded) => loaded.bankActions);

/**
 * The bank actions (docs/parity/banks.md): *Link account*, *Log in again*,
 * *Refresh accounts*, the accounts panel's *Save*, *Disconnect* and
 * *Update*. Their code loads in the background once the page has painted,
 * as the inbox's does; one used before it's in waits for it.
 */
export function useBankActions(onChanged: () => void) {
  const { active } = useCompanies();
  const { toast } = useToast();
  useEffect(() => {
    void loadBankActions();
  }, []);

  async function actions() {
    return (await loadBankActions())({ active, toast, onChanged });
  }

  return {
    link: async (bank: ConnectedBank | null = null): Promise<string | null> => (await actions()).link(bank),
    finishLink: async (linkToken: string, again: boolean): Promise<string | null> => (await actions()).finishLink(linkToken, again),
    refresh: async (bank: ConnectedBank): Promise<boolean> => (await actions()).refresh(bank),
    disconnect: async (bank: ConnectedBank, name: string): Promise<void> => (await actions()).disconnect(bank, name),
    saveMappings: async (bank: ConnectedBank, drafts: Readonly<Record<string, MappingDraft>>): Promise<SavedMappings> => (await actions()).saveMappings(bank, drafts),
    fetchAfterSave: async (bank: ConnectedBank): Promise<void> => (await actions()).fetchAfterSave(bank),
    update: async (banks: readonly ConnectedBank[]): Promise<void> => (await actions()).update(banks)
  };
}
