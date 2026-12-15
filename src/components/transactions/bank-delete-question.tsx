"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { RadioGroup } from "@/components/ui/radio-group";
import { BANK_NOT_CONNECTED } from "@/lib/transactions/delete-entry";

export type BankChoice = "pending" | "exclude";

const BANK_CHOICES = [
  { value: "pending", label: "Back to Pending" },
  { value: "exclude", label: "Exclude it" }
];

type BankDeleteQuestionProperties = {
  question: { title: string; message: string };
  bankNotConnected: boolean;
  onAnswer: (choice: BankChoice | null) => void;
};

/**
 * The question for an entry from the bank, or several with any from it
 * (docs/parity/editing.md, *Deleting one from the bank*): where its bank
 * transaction goes, *Back to Pending* chosen at first; only *Exclude it*
 * once its bank is known not to be connected.
 */
export function BankDeleteQuestion({ question, bankNotConnected, onAnswer }: BankDeleteQuestionProperties) {
  const [choice, setChoice] = useState<BankChoice>(bankNotConnected ? "exclude" : "pending");
  return (
    <Modal open onClose={() => onAnswer(null)} title={question.title} size="sm" onTop>
      <p className="mb-4 text-sm text-[var(--color-text-primary)]">{question.message}</p>
      <div className="mb-6">
        <RadioGroup label="In Bank Transactions:" value={choice} onChange={(value) => setChoice(value as BankChoice)} options={bankNotConnected ? BANK_CHOICES.filter((each) => each.value === "exclude") : BANK_CHOICES} />
        {bankNotConnected ? <p className="mt-2 text-xs text-[var(--color-icon-secondary)]">{BANK_NOT_CONNECTED}</p> : null}
      </div>
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={() => onAnswer(null)}>
          Cancel
        </Button>
        <Button variant="secondary" onClick={() => onAnswer(choice)}>
          Delete
        </Button>
      </div>
    </Modal>
  );
}
