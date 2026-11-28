"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { visibleCategories } from "@/lib/navigation/apps";

/** Goes on to the first page the sub menu lists (a static export can't redirect on the server). */
export function FirstAppPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace(visibleCategories()[0]?.items[0]?.href ?? "/");
  }, [router]);
  return null;
}
