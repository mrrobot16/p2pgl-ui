"use client";

import { useState } from "react";

import { AccountPreview, CurrencyChoice, type CurrencyPick } from "@/components/accounts/account-panel-parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { requestConfirmation } from "@/components/ui/confirm-dialog";
import { FilterSelect } from "@/components/ui/filter-select";
import { InputField } from "@/components/ui/input-field";
import { NumberField } from "@/components/ui/number-field";
import { Select, type SelectOption } from "@/components/ui/select";
import { SidePanel } from "@/components/ui/side-panel";
import { UpdateAccountDocument } from "@/graphql/generated/ledger/accounts";
import { openingDay, openNewAccount, type LedgerAsk } from "@/lib/accounts/account-changes";
import { accountNames, searchWords, shownName, shownNameProblem, shownPath } from "@/lib/accounts/account-display";
import { accountDetails, detailChanges, type AccountDetails, type Metadata } from "@/lib/accounts/account-details";
import { accountNameProblem, fullAccountName, mostUsedCurrency } from "@/lib/accounts/account-names";
import { BALANCE_SHEET_ROOTS } from "@/lib/accounts/account-type-keys";
import { ACCOUNT_TYPE_GROUPS, accountType, type AccountTypeKey } from "@/lib/accounts/account-types";
import { rememberLastAccount } from "@/lib/accounts/last-account";
import { CASH_FLOW_SECTIONS, automaticLabel, cashFlowSection } from "@/lib/accounts/cash-flow-sections";
import { changeSubaccountsQuestion, listedTypeOf, ownTypeOf, parentsFor, parentTypeOf, partwayMessage, subaccountsToChange } from "@/lib/accounts/subaccount-types";
import { formatShortDate, isIsoDate, todayIsoDate, type IsoDate } from "@/lib/reports/dates";

/** What the panel knows of an account: the chart's and the bank page's answers both carry this. */
export type PanelAccount = { name: string; closedOn: string | null; currencies: readonly string[]; metadata?: readonly Metadata[] | null };

export type AccountPanelMode =
  /**
   * `name`: what was typed in the picker it was opened from (docs/parity/app-shell.md); a `type` with no
   * `detailType` starts on its first; `asOf`: the day a balance sheet account opens, today by default (a bank
   * row's oldest waiting transaction, docs/parity/bank-transactions.md).
   */
  | { kind: "new"; parent?: string | null; type?: AccountTypeKey | null; detailType?: string | null; name?: string; asOf?: IsoDate }
  | { kind: "edit"; account: PanelAccount };

type AccountPanelProperties = {
  mode: AccountPanelMode;
  /** Every account of the books, closed ones too. */
  accounts: readonly PanelAccount[];
  ask: LedgerAsk;
  describe: (error: unknown) => string;
  onClose: () => void;
  /** After a save: the account's full name, whether it's a new one, and the name it shows. */
  onSaved: (fullName: string, created: boolean, shown: string) => void;
};

const AMOUNT_PATTERN = /^-?\d+(\.\d+)?$/;

const TYPE_OPTIONS: SelectOption[] = ACCOUNT_TYPE_GROUPS.flatMap((group) => group.types.map((type) => ({ value: type.key, label: type.label, group: group.label, description: type.description })));

// The *Cash flow section* choice that keeps no section of its own.
const AUTOMATIC = "automatic";

type StartingType = { type: AccountTypeKey | null; detailType: string | null };

/** What a subaccount starts with: the type its parent goes by, and the parent's detail type when that type is its own. */
function typeFromParent(parent: string, accounts: readonly PanelAccount[]): StartingType {
  const type = listedTypeOf(parent, accounts);
  const own = accountDetails(accounts.find((account) => account.name === parent)?.metadata);
  return { type, detailType: (own.type === type ? own.detailType : null) ?? accountType(type)?.detailTypes[0] ?? null };
}

/** The type and detail type the panel opens with. */
function startingType(mode: AccountPanelMode, accounts: readonly PanelAccount[]): StartingType {
  if (mode.kind === "new") {
    return mode.parent ? typeFromParent(mode.parent, accounts) : { type: mode.type ?? null, detailType: mode.detailType ?? accountType(mode.type)?.detailTypes[0] ?? null };
  }
  const { name, metadata } = mode.account;
  const own = ownTypeOf(mode.account);
  // With no type yet, a subaccount starts on its parent's: the only one offered.
  return own === null ? typeFromParent(name.slice(0, name.lastIndexOf(":")), accounts) : { type: own, detailType: accountDetails(metadata).detailType };
}

type Problems = Partial<Record<"name" | "type" | "detailType" | "parent" | "asOf" | "openingBalance" | "currency" | "save", string>>;

/**
 * QuickBooks' *New account* panel, in the old app's side panel
 * (docs/parity/chart-of-accounts.md, step 14); *Edit account* is the same
 * panel with the type kept within its root, where the name it shows can
 * change but the Beancount name can't (*Names shown*).
 */
export function AccountPanel({ mode, accounts, ask, describe, onClose, onSaved }: AccountPanelProperties) {
  const editing = mode.kind === "edit" ? mode.account : null;
  const before: AccountDetails = accountDetails(editing?.metadata);
  const editingRoot = editing?.name.split(":")[0] ?? null;
  const parentDetails = mode.kind === "new" && mode.parent ? accountDetails(accounts.find((account) => account.name === mode.parent)?.metadata) : null;
  // A subaccount has its parent's type: the only one *Edit account* offers.
  const requiredType = editing ? parentTypeOf(editing.name, accounts) : null;

  const [starting] = useState(() => startingType(mode, accounts));
  const names = accountNames(accounts);
  const [typed, setTyped] = useState(mode.kind === "new" ? (mode.name ?? "") : editing ? shownName(names, editing.name) : "");
  const [typeKey, setTypeKey] = useState<string>(starting.type ?? "");
  const [detailType, setDetailType] = useState<string>(starting.detailType ?? "");
  const [isSubaccount, setIsSubaccount] = useState(mode.kind === "new" && Boolean(mode.parent));
  const [parent, setParent] = useState(mode.kind === "new" ? (mode.parent ?? "") : "");
  const [asOf, setAsOf] = useState(mode.kind === "new" && mode.asOf ? mode.asOf : todayIsoDate());
  const [openingBalance, setOpeningBalance] = useState("");
  const [pick, setPick] = useState<CurrencyPick>(() => ({ currencies: [mostUsedCurrency(accounts)], any: false }));
  const [openingCurrency, setOpeningCurrency] = useState("");
  const [description, setDescription] = useState(editing ? (before.description ?? "") : "");
  const [cashFlow, setCashFlow] = useState<string>((editing ? before : parentDetails)?.cashFlow ?? AUTOMATIC);
  const [problems, setProblems] = useState<Problems>({});
  const [saving, setSaving] = useState(false);
  // The subaccounts a save that failed partway had already changed, as they are now.
  const [changed, setChanged] = useState<ReadonlyMap<string, AccountDetails>>(new Map());

  const type = accountType(typeKey);
  const root = editingRoot ?? type?.root ?? null;
  const openNames = accounts.filter((account) => !account.closedOn).map((account) => account.name);
  const fullName = editing ? editing.name : root ? fullAccountName(isSubaccount && parent ? parent : root, typed) : "";
  const knownCurrencies = [...new Set(accounts.flatMap((account) => account.currencies))].sort();
  const openingCurrencies = pick.any ? (knownCurrencies.length > 0 ? knownCurrencies : ["USD"]) : pick.currencies;
  const chosenOpeningCurrency = openingCurrencies.includes(openingCurrency) ? openingCurrency : (openingCurrencies[0] ?? "");
  const onBalanceSheet = root !== null && BALANCE_SHEET_ROOTS.includes(root);
  const takesOpeningBalance = !editing && onBalanceSheet;
  const typeOptions = TYPE_OPTIONS.filter((option) => {
    if (!editing) return true;
    // One that already differs from its parent's shows its type until it's changed.
    return requiredType ? option.value === requiredType || option.value === typeKey : accountType(option.value)?.root === editingRoot;
  });
  const parentOptions: SelectOption[] = type && !editing ? parentsFor(type.key, accounts).map((name) => ({ value: name, label: shownPath(names, name), keywords: searchWords(name) })) : [];
  const allNames = accounts.map((account) => account.name);
  // The parent the name sits under: the account's own, or for a new one the chosen parent or the root.
  const nameParent = editing ? editing.name.slice(0, editing.name.lastIndexOf(":")) : isSubaccount && parent ? parent : (root ?? "");

  function chooseType(key: string) {
    setTypeKey(key);
    const chosen = accountType(key);
    setDetailType(chosen?.detailTypes[0] ?? "");
    // A parent of another type no longer fits.
    if (chosen && parent && !parentsFor(chosen.key, accounts).includes(parent)) setParent("");
  }

  function checked(): Problems {
    const found: Problems = {};
    const nameProblem = shownNameProblem(typed, nameParent, names, allNames, editing?.name ?? null) ?? (editing ? null : accountNameProblem(typed, fullName, new Set(allNames)));
    if (nameProblem) found.name = nameProblem;
    if (!editing) {
      if (isSubaccount && !parent) found.parent = "Choose the parent account.";
      if (takesOpeningBalance && !isIsoDate(asOf)) found.asOf = "Enter a date.";
      if (!pick.any && pick.currencies.length === 0) found.currency = "Choose a currency, or Any currency.";
      if (takesOpeningBalance && openingBalance.trim() !== "" && !AMOUNT_PATTERN.test(openingBalance.trim().replaceAll(",", ""))) found.openingBalance = "Enter an amount, such as 50.00.";
    }
    if (!type) found.type = "Choose an account type.";
    if (!detailType) found.detailType = "Choose a detail type.";
    return found;
  }

  /**
   * Saves *Edit account*. A new type reaches the subaccounts that have
   * another, once confirmed: they're saved first and the account last, so
   * after a failure partway, saving again finishes it.
   */
  async function saveChanges(name: string, details: AccountDetails) {
    const typeChanged = details.type !== before.type || changed.size > 0;
    const current = accounts.map((account) => ({ ...account, details: changed.get(account.name) ?? accountDetails(account.metadata) }));
    const subaccounts = details.type && typeChanged ? subaccountsToChange(name, details.type, current) : [];
    if (details.type && subaccounts.length > 0 && !(await requestConfirmation(changeSubaccountsQuestion(subaccounts.length, details.type, name)))) return;
    setSaving(true);
    const saved = new Map(changed);
    let done = 0;
    try {
      for (const subaccount of subaccounts) {
        const after: AccountDetails = { ...subaccount.details, type: details.type, detailType: details.detailType };
        await ask(UpdateAccountDocument.toString(), { name: subaccount.name, metadata: detailChanges(subaccount.details, after) });
        saved.set(subaccount.name, after);
        done += 1;
      }
      const changes = detailChanges(before, details);
      if (changes.length > 0) await ask(UpdateAccountDocument.toString(), { name, metadata: changes });
      // Jump to Last goes back to it, from whichever screen it was saved on.
      rememberLastAccount(name);
      onSaved(name, false, details.name ?? shownName(names, name));
    } catch (error) {
      setProblems({ save: subaccounts.length === 0 ? describe(error) : partwayMessage(shownName(names, name), done, subaccounts.length, describe(error)) });
      setChanged(saved);
      setSaving(false);
    }
  }

  async function save() {
    const found = checked();
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    const details: AccountDetails = { type: type?.key ?? null, detailType, description, cashFlow: onBalanceSheet ? cashFlowSection(cashFlow) : null, name: typed.trim() };
    if (editing) {
      await saveChanges(editing.name, details);
      return;
    }
    setSaving(true);
    const amount = openingBalance.trim().replaceAll(",", "");
    const result = await openNewAccount(
      ask,
      { fullName, asOf: openingDay(root ?? "", asOf), currencies: pick.any ? [] : pick.currencies, details, openingBalance: takesOpeningBalance && amount !== "" ? { number: amount, currency: chosenOpeningCurrency } : null },
      new Set(accounts.map((account) => account.name)),
      () => crypto.randomUUID(),
      describe
    );
    if (result.ok) {
      rememberLastAccount(fullName);
      onSaved(fullName, true, typed.trim());
      return;
    }
    setProblems({ save: result.message });
    // Opened already: saving again would open it twice; the chart shows it after Cancel.
    setSaving(result.opened);
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title={editing ? "Edit account" : "New account"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving..." : editing ? "Save changes" : "Save"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <InputField
          label="Account name*"
          autoFocus={!editing}
          value={typed}
          error={problems.name}
          hint={editing ? `In the books as ${editing.name}. A new name shows on every screen; the books keep this one.` : fullName ? `Full name: ${fullName}` : undefined}
          onChange={(event) => setTyped(event.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Account type*" value={typeKey} onChange={chooseType} options={typeOptions} placeholder="Select account type" allowCustomValue={false} showCheckmark error={problems.type} hint={requiredType ? "A subaccount has its parent's type." : undefined} />
          <Select
            label="Detail type*"
            value={detailType}
            onChange={setDetailType}
            options={(type?.detailTypes ?? []).map((each) => ({ value: each, label: each }))}
            placeholder="Select detail type"
            allowCustomValue={false}
            disabled={!type}
            error={problems.detailType}
          />
        </div>
        {editing ? null : (
          <div className="flex flex-col gap-3">
            <Checkbox label="Make this a subaccount" checked={isSubaccount} onChange={(event) => setIsSubaccount(event.target.checked)} />
            {isSubaccount ? (
              <Select
                label="Parent account"
                value={parent}
                onChange={setParent}
                options={parentOptions}
                placeholder={root ? "Select parent account" : "Pick an account type first"}
                allowCustomValue={false}
                disabled={!root}
                error={problems.parent}
              />
            ) : null}
          </div>
        )}
        {/* *As of* only with a balance sheet account's opening balance; the others open on January 1, 1970. */}
        {takesOpeningBalance ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-start gap-2">
              <NumberField label="Opening balance" placeholder="0.00" value={openingBalance} error={problems.openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} className="flex-1" />
              <FilterSelect label="Opening balance currency" value={chosenOpeningCurrency} onChange={setOpeningCurrency} className="mt-5 w-28">
                {openingCurrencies.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </FilterSelect>
            </div>
            <InputField label="As of" type="date" value={asOf} error={problems.asOf} hint={isIsoDate(asOf) ? `We'll start tracking from ${formatShortDate(asOf)} onwards.` : undefined} onChange={(event) => setAsOf(event.target.value)} />
          </div>
        ) : null}
        {editing ? null : <CurrencyChoice known={knownCurrencies} pick={pick} error={problems.currency} onChange={setPick} />}
        {onBalanceSheet ? (
          <Select
            label="Cash flow section"
            value={cashFlow}
            onChange={setCashFlow}
            options={[{ value: AUTOMATIC, label: automaticLabel(type?.key ?? null) }, ...CASH_FLOW_SECTIONS]}
            placeholder="Select cash flow section"
            allowCustomValue={false}
            showCheckmark
            hint="Where this account shows on the Statement of Cash Flows."
          />
        ) : null}
        <InputField label="Description" value={description} onChange={(event) => setDescription(event.target.value)} />
        {problems.save ? (
          <p role="alert" className="text-sm text-[var(--color-negative)]">
            {problems.save}
          </p>
        ) : null}
        {root && !editing ? <AccountPreview root={root} openNames={openNames} newName={fullName} names={fullName ? new Map(names).set(fullName, typed.trim()) : names} /> : null}
      </div>
    </SidePanel>
  );
}
