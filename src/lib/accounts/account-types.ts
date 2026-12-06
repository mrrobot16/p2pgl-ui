/**
 * QuickBooks' 15 account types and their detail types, as its *New
 * account* panel lists them (carried over from the old app's
 * `account-detail-types.ts`). A type decides the Beancount root an account
 * is opened under; it's kept in the account's `ui-type` metadata by its
 * key, and the detail type in `ui-detail-type` by its words
 * (docs/parity/chart-of-accounts.md, step 14).
 */

export type AccountRoot = "Assets" | "Liabilities" | "Equity" | "Income" | "Expenses";

/**
 * The type keys kept in an account's `ui-type`. gl-node reads the balance
 * sheet ones for its statement of cash flows (docs/api-gaps.md item 22):
 * don't rename a key without telling the gl-node session.
 */
export type AccountTypeKey =
  | "bank"
  | "accounts-receivable"
  | "other-current-asset"
  | "fixed-asset"
  | "other-asset"
  | "credit-card"
  | "accounts-payable"
  | "other-current-liability"
  | "long-term-liability"
  | "equity"
  | "income"
  | "other-income"
  | "cost-of-goods-sold"
  | "expenses"
  | "other-expense";

export type AccountType = {
  key: AccountTypeKey;
  label: string;
  root: AccountRoot;
  /** The one line QuickBooks shows beside the type. */
  description: string;
  detailTypes: readonly string[];
};

export type AccountTypeGroup = { label: string; root: AccountRoot; types: readonly AccountType[] };

export const ACCOUNT_TYPE_GROUPS: readonly AccountTypeGroup[] = [
  {
    label: "Asset",
    root: "Assets",
    types: [
      { key: "bank", label: "Bank", root: "Assets", description: "Tracks transactions for a bank account", detailTypes: ["Cash on hand", "Checking", "Money Market", "Rents Held in Trust", "Savings", "Trust account"] },
      { key: "accounts-receivable", label: "Accounts receivable (A/R)", root: "Assets", description: "Tracks money owed to your business by customers", detailTypes: ["Accounts Receivable (A/R)"] },
      {
        key: "other-current-asset",
        label: "Other Current Assets",
        root: "Assets",
        description: "Tracks assets likely to be converted to cash or used up within one year",
        detailTypes: [
          "Allowance for Bad Debts",
          "Development Costs",
          "Employee Cash Advances",
          "Inventory",
          "Investment - Mortgage/Real Estate Loans",
          "Investment - Tax-Exempt Securities",
          "Investment - U.S. Government Obligations",
          "Investments - Other",
          "Loans To Officers",
          "Loans to Others",
          "Loans to Stockholders",
          "Other Current Assets",
          "Prepaid Expenses",
          "Retainage",
          "Undeposited Funds"
        ]
      },
      {
        key: "fixed-asset",
        label: "Fixed Assets",
        root: "Assets",
        description: "Tracks depreciable assets your business owns and uses to generate income",
        detailTypes: [
          "Accumulated Amortization",
          "Accumulated Depletion",
          "Accumulated Depreciation",
          "Buildings",
          "Depletable Assets",
          "Fixed Asset Computers",
          "Fixed Asset Copiers",
          "Fixed Asset Furniture",
          "Fixed Asset Software",
          "Furniture & Fixtures",
          "Intangible Assets",
          "Land",
          "Leasehold Improvements",
          "Machinery & Equipment",
          "Other fixed assets",
          "Vehicles"
        ]
      },
      {
        key: "other-asset",
        label: "Other Assets",
        root: "Assets",
        description: "Tracks long-term assets that aren't classified as fixed assets",
        detailTypes: ["Accumulated Amortization of Other Assets", "Goodwill", "Lease Buyout", "Licenses", "Organizational Costs", "Other Long-term Assets", "Security Deposits"]
      }
    ]
  },
  {
    label: "Liability",
    root: "Liabilities",
    types: [
      { key: "credit-card", label: "Credit Card", root: "Liabilities", description: "Tracks transactions on a business credit card", detailTypes: ["Credit Card"] },
      { key: "accounts-payable", label: "Accounts payable (A/P)", root: "Liabilities", description: "Tracks money your business owes to vendors", detailTypes: ["Accounts Payable (A/P)"] },
      {
        key: "other-current-liability",
        label: "Other Current Liabilities",
        root: "Liabilities",
        description: "Tracks short-term obligations due within one year, not tracked elsewhere",
        detailTypes: [
          "Deferred Revenue",
          "Federal Income Tax Payable",
          "Insurance Payable",
          "Line of Credit",
          "Loan Payable",
          "Other Current Liabilities",
          "Payroll Clearing",
          "Payroll Tax Payable",
          "Prepaid Expenses Payable",
          "Rents in trust - Liability",
          "Sales Tax Payable",
          "State/Local Income Tax Payable",
          "Trust Accounts - Liabilities",
          "Undistributed Tips"
        ]
      },
      {
        key: "long-term-liability",
        label: "Long Term Liabilities",
        root: "Liabilities",
        description: "Tracks loans and other obligations due in more than 12 months",
        detailTypes: ["Notes Payable", "Other Long Term Liabilities", "Shareholder Notes Payable"]
      }
    ]
  },
  {
    label: "Equity",
    root: "Equity",
    types: [
      {
        key: "equity",
        label: "Equity",
        root: "Equity",
        description: "Tracks the owner's or shareholders' investment in the business",
        detailTypes: [
          "Accumulated Adjustment",
          "Common Stock",
          "Estimated Taxes",
          "Health Insurance Premium",
          "Health Savings Account Contribution",
          "Opening Balance Equity",
          "Owner's Equity",
          "Paid-In Capital or Surplus",
          "Partner Contributions",
          "Partner Distributions",
          "Partner's Equity",
          "Personal Expense",
          "Personal Income",
          "Preferred Stock",
          "Retained Earnings",
          "Treasury Stock"
        ]
      }
    ]
  },
  {
    label: "Income",
    root: "Income",
    types: [
      {
        key: "income",
        label: "Income",
        root: "Income",
        description: "Tracks money earned from your normal business operations",
        detailTypes: ["Discounts/Refunds Given", "Non-Profit Income", "Other Primary Income", "Sales of Product Income", "Service/Fee Income", "Unapplied Cash Payment Income"]
      },
      {
        key: "other-income",
        label: "Other Income",
        root: "Income",
        description: "Tracks income earned outside of normal business operations",
        detailTypes: ["Dividend Income", "Interest Earned", "Other Investment Income", "Other Miscellaneous Income", "Tax-Exempt Interest"]
      }
    ]
  },
  {
    label: "Expense",
    root: "Expenses",
    types: [
      {
        key: "cost-of-goods-sold",
        label: "Cost of Goods Sold",
        root: "Expenses",
        description: "Tracks the direct costs of producing the goods or services you sell",
        detailTypes: ["Cost of labor - COS", "Equipment Rental - COS", "Other Costs of Services - COS", "Shipping, Freight & Delivery - COS", "Supplies & Materials - COGS"]
      },
      {
        key: "expenses",
        label: "Expenses",
        root: "Expenses",
        description: "Tracks money spent running your business",
        detailTypes: [
          "Advertising/Promotional",
          "Auto",
          "Bad Debts",
          "Bank Charges",
          "Charitable Contributions",
          "Communication",
          "Cost of Labor",
          "Dues & subscriptions",
          "Entertainment",
          "Entertainment Meals",
          "Equipment Rental",
          "Finance costs",
          "Insurance",
          "Interest Paid",
          "Legal & Professional Fees",
          "Office/General Administrative Expenses",
          "Other Business Expenses",
          "Other Miscellaneous Service Cost",
          "Payroll Expenses",
          "Payroll Tax Expenses",
          "Payroll Wage Expenses",
          "Promotional Meals",
          "Rent or Lease of Buildings",
          "Repair & Maintenance",
          "Shipping, Freight & Delivery",
          "Supplies & Materials",
          "Taxes Paid",
          "Travel",
          "Travel Meals",
          "Unapplied Cash Bill Payment Expense",
          "Utilities"
        ]
      },
      {
        key: "other-expense",
        label: "Other Expense",
        root: "Expenses",
        description: "Tracks expenses that don't fit your normal operating expenses",
        detailTypes: [
          "Amortization",
          "Depreciation",
          "Exchange Gain or Loss",
          "Gas And Fuel",
          "Home Office",
          "Homeowner Rental Insurance",
          "Mortgage Interest Home Office",
          "Other Home Office Expenses",
          "Other Miscellaneous Expense",
          "Other Vehicle Expenses",
          "Parking and Tolls",
          "Penalties & Settlements",
          "Property Tax Home Office",
          "Rent and Lease Home Office",
          "Repairs and Maintenance Home Office",
          "Utilities Home Office",
          "Vehicle",
          "Vehicle Insurance",
          "Vehicle Lease",
          "Vehicle Loan",
          "Vehicle Loan Interest",
          "Vehicle Registration",
          "Vehicle Repairs",
          "Wash and Road Services"
        ]
      }
    ]
  }
];

export const ACCOUNT_TYPES: readonly AccountType[] = ACCOUNT_TYPE_GROUPS.flatMap((group) => group.types);

/** The type kept under a key, or null for none or one this list doesn't know. */
export function accountType(key: string | null | undefined): AccountType | null {
  return ACCOUNT_TYPES.find((type) => type.key === key) ?? null;
}

/** The types an account under this root may have (Edit changes a type within its root only). */
export function typesUnder(root: string): AccountType[] {
  return ACCOUNT_TYPES.filter((type) => type.root === root);
}

/** The roots whose accounts hold money (an opening balance; Make inactive refused while not zero). */
export const BALANCE_SHEET_ROOTS: readonly string[] = ["Assets", "Liabilities", "Equity"];
