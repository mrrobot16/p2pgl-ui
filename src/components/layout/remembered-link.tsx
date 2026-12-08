"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

import { loadAddressMemory } from "@/components/layout/address-memory";

type RememberedLinkProperties = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * A link to a page with filters that opens it as this tab left it
 * (docs/parity/app-shell.md, *coming back to a page as it was left*). The
 * plain address stays the link's own, for opening it in a new tab or
 * window.
 */
export function RememberedLink({ href, onNavigate, ...properties }: RememberedLinkProperties) {
  const router = useRouter();
  return (
    <Link
      {...properties}
      href={href}
      onNavigate={(event) => {
        onNavigate?.(event);
        // The memory is loaded by the time a page has shown; the move waits for it otherwise.
        event.preventDefault();
        void loadAddressMemory().then((memory) => router.push(memory.rememberedAddress(href)));
      }}
    />
  );
}
