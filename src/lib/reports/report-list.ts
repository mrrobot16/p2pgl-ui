import { ArrowLeftRight, BarChart2, FileSearch, FolderKanban, ListChecks, Scale, Users, type LucideIcon } from "lucide-react";

export type ReportIdentifier = "profit-and-loss" | "balance-sheet" | "cash-flows" | "trial-balance" | "pl-detail" | "by-payee" | "by-project";

export type ReportListItem = {
  identifier: ReportIdentifier;
  label: string;
  href: string;
  icon: LucideIcon;
  /** What its filters are: a period (Profit and Loss, Balance Sheet, Statement of Cash Flows, P&L Detail, By Payee, By Project) or one date (Trial Balance). Tabs keep the filters between reports of a kind. */
  filters: "period" | "asOf";
};

/**
 * The standard reports that are built, in the old app's order, with the
 * Statement of Cash Flows (not in the old app) after the other two
 * statements. The Standard Reports page and the
 * tabs above each report both list these; a report is added here once its
 * screen is built (nothing on screen is a stub).
 */
export const BUILT_REPORTS: readonly ReportListItem[] = [
  { identifier: "profit-and-loss", label: "Profit and Loss", href: "/app/reports/profit-loss", icon: BarChart2, filters: "period" },
  { identifier: "balance-sheet", label: "Balance Sheet", href: "/app/reports/balance-sheet", icon: Scale, filters: "period" },
  { identifier: "cash-flows", label: "Statement of Cash Flows", href: "/app/reports/cash-flows", icon: ArrowLeftRight, filters: "period" },
  { identifier: "trial-balance", label: "Trial Balance", href: "/app/reports/trial-balance", icon: ListChecks, filters: "asOf" },
  { identifier: "pl-detail", label: "P&L Detail", href: "/app/reports/pl-detail", icon: FileSearch, filters: "period" },
  { identifier: "by-payee", label: "By Payee", href: "/app/reports/by-payee", icon: Users, filters: "period" },
  { identifier: "by-project", label: "By Project", href: "/app/reports/by-project", icon: FolderKanban, filters: "period" }
];
