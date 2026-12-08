"use client";

import { useEffect, useRef, useState } from "react";

import { InfoRow } from "@/components/company/info-row";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast/toast-context";
import { useCompanies } from "@/lib/companies/use-companies";
import { booksFileMessage, booksFileName, fetchBooksFile } from "@/lib/company/books-file";

const COPY_REFUSED_MESSAGE = "Your browser didn't allow copying. Download the file instead.";
// The browser reads the file after the click: its address is let go once it surely has.
const ADDRESS_KEPT_MILLISECONDS = 10_000;

function saveFile(file: Blob, name: string): void {
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(address), ADDRESS_KEPT_MILLISECONDS);
}

/**
 * *Export data* (docs/parity/export-data.md): the company's books as a
 * Beancount file, saved or copied. Nothing is asked until a button is
 * clicked, and leaving the page cancels what's under way.
 */
export function ExportDataCard() {
  const { active } = useCompanies();
  const { toast } = useToast();
  const [working, setWorking] = useState<"copy" | "download" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const underWay = useRef<AbortController | null>(null);
  useEffect(() => () => underWay.current?.abort(), []);

  async function run(kind: "copy" | "download") {
    if (!active) return;
    const controller = new AbortController();
    underWay.current = controller;
    setWorking(kind);
    setProblem(null);
    let nodeFailure: { error: unknown } | null = null;
    const file = () =>
      fetchBooksFile(active, controller.signal).catch((error: unknown) => {
        nodeFailure = { error };
        throw error;
      });
    try {
      if (kind === "download") {
        const name = booksFileName(active.ledgerName);
        saveFile(await file(), name);
        toast({ variant: "success", title: "Books downloaded", description: name });
      } else {
        // No clipboard on a plain http:// address: nothing is asked of the node for it.
        if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("no clipboard");
        // The clipboard is given the file to come: asked for after the wait, Safari no longer counts it as the click's.
        const text = file().then((books) => new Blob([books], { type: "text/plain" }));
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
        toast({ variant: "success", title: "Books copied" });
      }
    } catch {
      if (controller.signal.aborted) return;
      // Refused by the clipboard, the file may still be on its way.
      controller.abort();
      const failure = nodeFailure as { error: unknown } | null;
      setProblem(failure ? booksFileMessage(failure.error, active.nodeUrl) : kind === "copy" ? COPY_REFUSED_MESSAGE : booksFileMessage(null, active.nodeUrl));
    }
    setWorking(null);
  }

  return (
    <section aria-labelledby="export-data" className="mt-6 max-w-3xl rounded-lg border border-[var(--color-divider-tertiary)] bg-[var(--color-container-background-primary)]">
      <h2 id="export-data" className="px-6 pb-5 pt-6 text-lg font-semibold text-[var(--color-text-global)]">
        Export data
      </h2>
      <dl>
        <InfoRow
          label="Beancount file"
          action={
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" className="w-24" disabled={working !== null} onClick={() => void run("copy")}>
                {working === "copy" ? "Copying..." : "Copy"}
              </Button>
              <Button variant="secondary" size="sm" className="w-32" disabled={working !== null} onClick={() => void run("download")}>
                {working === "download" ? "Downloading..." : "Download"}
              </Button>
            </div>
          }
        >
          All your books as a .bean file, for your accountant or Beancount tools. It isn&apos;t a backup.
          {problem ? (
            <span role="alert" className="mt-2 block text-[var(--color-negative)]">
              {problem}
            </span>
          ) : null}
        </InfoRow>
      </dl>
    </section>
  );
}
