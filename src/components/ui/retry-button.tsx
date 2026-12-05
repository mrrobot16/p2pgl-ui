"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

/** How long *Try again* waits after a read that ran past the node's time limit: the node may still be working on it. */
export const TIMEOUT_RETRY_MILLISECONDS = 10_000;

/**
 * *Try again* under a failed read (docs/parity/app-shell.md): at once for
 * any failure but a timed-out read (gl-node 0.8.0's 504), which the node may
 * still be working on, so the button waits 10 seconds first.
 */
export function RetryButton({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  // A `GlNodeError` of kind `timeout` (src/lib/gl-node/client.ts), read without importing the client here.
  const timedOut = typeof error === "object" && error !== null && "kind" in error && error.kind === "timeout";
  // The failure whose wait is over.
  const [waited, setWaited] = useState<unknown>(null);
  useEffect(() => {
    if (!timedOut) return;
    const timer = window.setTimeout(() => setWaited(error), TIMEOUT_RETRY_MILLISECONDS);
    return () => window.clearTimeout(timer);
  }, [error, timedOut]);

  return (
    <Button size="sm" onClick={onRetry} disabled={timedOut && waited !== error}>
      Try again
    </Button>
  );
}
