"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

/** The tab's memory of addresses (remembered-addresses.ts): out of every page's first load, fetched once, after it shows. */
export const loadAddressMemory = () => import("@/lib/navigation/remembered-addresses");

function RememberShownAddress() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => {
    if (pathname) void loadAddressMemory().then((memory) => memory.rememberAddress(pathname, query));
  }, [pathname, query]);
  return null;
}

/**
 * Remembers, for the tab, the address each page with filters shows
 * (docs/parity/app-shell.md, *coming back to a page as it was left*), so
 * the side menu, the Reports list and the Journal Entry form's way out open
 * it again as it was left. Shows nothing.
 */
export function AddressMemory() {
  // useSearchParams needs a boundary in a static export.
  return (
    <Suspense fallback={null}>
      <RememberShownAddress />
    </Suspense>
  );
}
