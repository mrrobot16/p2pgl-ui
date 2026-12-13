"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { COLUMN_LINES, useColumnResize } from "@/components/ui/column-resize";
import { Skeleton } from "@/components/ui/skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { NodeStatusDocument, VerifyBooksDocument } from "@/graphql/generated/ledger/node-status";
import { connectionErrorMessage } from "@/lib/companies/connection-messages";
import { useCompanies } from "@/lib/companies/use-companies";
import { useAllows } from "@/lib/companies/use-key-holder";
import { useLedgerQuery } from "@/lib/gl-node/use-ledger-query";
import { formatAmount } from "@/lib/money/format-amount";
import { formatShortDate } from "@/lib/reports/dates";
import { assertionsLine, quarantineLine, statusWord, structureLine, truncatedLine, unreadableLine } from "@/lib/node-status/status";
import { accountTitle } from "@/lib/transactions/transaction-rows";
import { accountNames } from "@/lib/accounts/account-display";

const SECTION_HEADING = "mb-3 text-lg font-semibold text-[var(--color-text-global)]";
const HEADER_CELL = "relative h-10 overflow-hidden text-ellipsis whitespace-nowrap px-3 text-left text-sm font-semibold text-[var(--color-text-global)]";
const CELL = "px-3 py-2 text-sm text-[var(--color-text-primary)]";

function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { active } = useCompanies();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 text-sm text-[var(--color-negative)]">
      {connectionErrorMessage(error, active?.nodeUrl ?? "")}
      <RetryButton error={error} onRetry={onRetry} />
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-[var(--color-icon-secondary)]">{label}</dt>
      <dd className="mt-1 text-base text-[var(--color-text-global)]">{children}</dd>
    </div>
  );
}

/** What `verify` found, once *Check the books* is pressed; pressed again, it asks again. */
function BooksCheck() {
  const answer = useLedgerQuery(VerifyBooksDocument, {});
  const check = answer.data?.verify ?? null;
  const names = accountNames(answer.data?.accounts ?? []);
  // Each heading's right edge resizes its column; Account takes what's left.
  const columns = useColumnResize("balance-assertions", 4, 0);
  return (
    <div className="flex flex-col gap-4" aria-busy={answer.loading}>
      <div>
        <Button variant="primary" onClick={answer.retry} disabled={answer.loading}>
          {answer.loading ? "Checking the books…" : "Check the books"}
        </Button>
      </div>
      {answer.error !== null ? <Failure error={answer.error} onRetry={answer.retry} /> : null}
      {check ? (
        <div role="status" aria-label="What the check found" className={`flex flex-col gap-4 ${answer.loading ? "opacity-60" : ""}`}>
          <div>
            <p className={`text-base font-semibold ${check.ok ? "text-[var(--color-text-global)]" : "text-[var(--color-negative)]"}`}>{structureLine(check)}</p>
            {check.errors.length > 0 ? (
              <ul className="mt-2 list-disc pl-6 text-sm text-[var(--color-text-primary)]">
                {check.errors.map((problem, index) => (
                  <li key={index} className="break-words">
                    {problem}
                  </li>
                ))}
              </ul>
            ) : null}
            {truncatedLine(check.truncated) ? <p className="mt-1 text-sm text-[var(--color-text-primary)]">{truncatedLine(check.truncated)}</p> : null}
          </div>

          <div>
            <p className={`text-base font-semibold ${check.balanceAssertions.ok ? "text-[var(--color-text-global)]" : "text-[var(--color-negative)]"}`}>{assertionsLine(check.balanceAssertions)}</p>
            {check.balanceAssertions.failures.length > 0 ? (
              <table style={columns.tableStyle} className={`${COLUMN_LINES} mt-2 w-full max-w-3xl border-collapse`}>
                <colgroup>
                  <col style={columns.columnStyle(0)} />
                  <col style={columns.columnStyle(1)} />
                  <col style={columns.columnStyle(2)} />
                  <col style={columns.columnStyle(3)} />
                </colgroup>
                <thead className="border-b border-[var(--color-table-divider-strong)]">
                  <tr>
                    <th className={HEADER_CELL}>
                      Account
                      {columns.handle(0, "Account")}
                    </th>
                    <th className={HEADER_CELL}>
                      Date
                      {columns.handle(1, "Date")}
                    </th>
                    <th className={`${HEADER_CELL} text-right`}>
                      Expected
                      {columns.handle(2, "Expected")}
                    </th>
                    <th className={`${HEADER_CELL} text-right`}>
                      Actual
                      {columns.handle(3, "Actual")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {check.balanceAssertions.failures.map((failure, index) => (
                    <tr key={index} className="border-t border-[var(--color-table-divider)]">
                      <td className={CELL}>{accountTitle(failure.account, names)}</td>
                      <td className={CELL}>{formatShortDate(failure.date)}</td>
                      <td className={`${CELL} text-right tabular-nums`}>{formatAmount({ number: failure.expected, currency: failure.currency })}</td>
                      <td className={`${CELL} text-right tabular-nums`}>
                        {formatAmount({ number: failure.actual, currency: failure.currency })}
                        {failure.actualExact ? null : <span className="ml-1 text-xs text-[var(--color-icon-secondary)]">(rounded)</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>

          {quarantineLine(check.quarantinedTotal) ? (
            <div>
              <p className="text-base font-semibold text-[var(--color-negative)]">{quarantineLine(check.quarantinedTotal)}</p>
              <ul className="mt-2 font-mono text-xs text-[var(--color-text-primary)]">
                {check.quarantined.map((identifier) => (
                  <li key={identifier} className="break-all">
                    {identifier}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {unreadableLine(check.unparsableBlocks) ? <p className="text-base font-semibold text-[var(--color-negative)]">{unreadableLine(check.unparsableBlocks)}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Settings › Books › Node status (docs/parity/node-status.md): how this
 * gl-node is and who it's connected to, from one request; *Check the
 * books* runs `verify` on demand, as it re-hashes every record.
 */
export function NodeStatusScreen() {
  const { active } = useCompanies();
  const allows = useAllows();
  const answer = useLedgerQuery(NodeStatusDocument, {});
  const [checking, setChecking] = useState(false);
  const status = answer.data;

  return (
    <>
      <h1 className="mb-8 text-[32px] font-normal leading-10 text-[var(--color-text-global)]">Node status</h1>

      <section aria-labelledby="this-node" className="mb-10">
        <h2 id="this-node" className={SECTION_HEADING}>
          This node
        </h2>
        {answer.error !== null ? (
          <Failure error={answer.error} onRetry={answer.retry} />
        ) : status === null ? (
          <Skeleton className="h-14 w-full max-w-2xl rounded" />
        ) : (
          <dl className="grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-4">
              <Fact label="Address">
                <span className="break-all font-mono text-sm">{active?.nodeUrl}</span>
              </Fact>
            </div>
            <Fact label="Status">{statusWord(status.health.status)}</Fact>
            <Fact label="Version">{status.health.version}</Fact>
            <Fact label="Peers connected">{status.health.peers}</Fact>
            <Fact label="Heads">
              {status.health.heads}
              <span className="block text-xs text-[var(--color-icon-secondary)]">the books&apos; latest entries</span>
            </Fact>
          </dl>
        )}
      </section>

      <section aria-labelledby="peers" className="mb-10">
        <h2 id="peers" className={SECTION_HEADING}>
          Peers
        </h2>
        {status === null ? null : status.peers.length === 0 ? (
          <p className="text-sm text-[var(--color-text-primary)]">No peers are connected.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-[var(--color-icon-secondary)]">gl-node names each peer by its id only; their addresses aren&apos;t shown yet.</p>
            <ul className="flex flex-col gap-1">
              {status.peers.map((peer) => (
                <li key={peer.id} className="break-all font-mono text-sm text-[var(--color-text-primary)]">
                  {peer.id}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {allows("verify") ? (
        <section aria-labelledby="the-books">
          <h2 id="the-books" className={SECTION_HEADING}>
            The books
          </h2>
          {checking ? (
            <BooksCheck />
          ) : (
            <Button variant="primary" onClick={() => setChecking(true)}>
              Check the books
            </Button>
          )}
        </section>
      ) : null}
    </>
  );
}
