"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useShownNavigation } from "@/lib/companies/use-key-holder";

/** Goes on to `href` (a static export can't redirect on the server). */
export function GoOnTo({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(href);
  }, [href, router]);
  return null;
}

/** Goes on to the first page the key may open. */
export function FirstAppPage() {
  const { firstPage } = useShownNavigation();
  return firstPage ? <GoOnTo href={firstPage.href} /> : null;
}

/** Goes on to the first settings page the key may open. */
export function FirstSettingsPage() {
  const { settingsLink } = useShownNavigation();
  return settingsLink ? <GoOnTo href={settingsLink.href} /> : null;
}
