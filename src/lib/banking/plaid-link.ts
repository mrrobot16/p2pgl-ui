"use client";

/**
 * Plaid Link, the window Plaid draws to log in to a bank (docs/parity/
 * banks.md). Its script comes from Plaid, loaded only when someone connects
 * a bank, never with the page.
 */

const PLAID_LINK_SCRIPT = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";

/** Where the link token waits while a bank's own login page (OAuth) has the person, so `/app/banking/plaid-oauth` can open Link again. */
const LINK_SESSION_KEY = "newgl:plaid-link";

type PlaidHandler = { open: () => void; exit: (options?: { force: boolean }) => void; destroy: () => void };

type PlaidLinkOptions = {
  token: string;
  receivedRedirectUri?: string;
  onSuccess: (publicToken: string) => void;
  onExit: (error: { error_code?: string; display_message?: string | null; error_message?: string } | null) => void;
};

type PlaidFactory = { create: (options: PlaidLinkOptions) => PlaidHandler };

declare global {
  interface Window {
    Plaid?: PlaidFactory;
  }
}

let loading: Promise<PlaidFactory> | null = null;

/** Loads Plaid's script once; later calls share it. */
function loadPlaidLink(): Promise<PlaidFactory> {
  if (window.Plaid) return Promise.resolve(window.Plaid);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PLAID_LINK_SCRIPT;
    script.async = true;
    script.onload = () => (window.Plaid ? resolve(window.Plaid) : reject(new Error("Plaid Link didn't load.")));
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Plaid Link couldn't be loaded. Check the connection and try again."));
    };
    document.head.append(script);
  });
  return loading;
}

/** A Link session the OAuth return page carries on: the token, and the bank when logging in to it again. */
export type LinkSession = { linkToken: string; itemId: string | null };

export function keepLinkSession(session: LinkSession): void {
  try {
    window.sessionStorage.setItem(LINK_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Without storage a bank that logs in on its own site can't come back to Link; the others still connect.
  }
}

/** The kept session, once: taken, it's gone. */
export function takeLinkSession(): LinkSession | null {
  try {
    const stored = window.sessionStorage.getItem(LINK_SESSION_KEY);
    window.sessionStorage.removeItem(LINK_SESSION_KEY);
    const session = stored ? (JSON.parse(stored) as Partial<LinkSession>) : null;
    return session && typeof session.linkToken === "string" ? { linkToken: session.linkToken, itemId: typeof session.itemId === "string" ? session.itemId : null } : null;
  } catch {
    return null;
  }
}

/**
 * Opens Link with a token from `createPlaidLinkToken`. Resolves with the
 * public token Link hands back, or null when the person leaves Link;
 * rejects when Link can't load or Plaid reports an error.
 */
export async function openPlaidLink(linkToken: string, receivedRedirectUri?: string): Promise<string | null> {
  const plaid = await loadPlaidLink();
  return new Promise((resolve, reject) => {
    const handler = plaid.create({
      token: linkToken,
      receivedRedirectUri,
      onSuccess: (publicToken) => {
        handler.destroy();
        resolve(publicToken);
      },
      onExit: (error) => {
        handler.destroy();
        if (error) reject(new Error(error.display_message || error.error_message || "Plaid couldn't connect the bank."));
        else resolve(null);
      }
    });
    handler.open();
  });
}
