"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { visibleCategories } from "@/lib/navigation/apps";

/** Goes on to `href` (a static export can't redirect on the server). */
export function GoOnTo({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(href);
  }, [href, router]);
  return null;
}

/** Goes on to the first page the sub menu lists. */
export function FirstAppPage() {
  return <GoOnTo href={visibleCategories()[0]?.items[0]?.href ?? "/"} />;
}
