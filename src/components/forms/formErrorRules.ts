// src/components/forms/formErrorRules.ts
//
// What the form pages share about showing a problem: the class of a field, the one primary button, the ids that tie a
// field to its words, and the rule the browser applies to an email field. The components that draw the words are in
// formErrors.tsx.

/** One thing to change: the field's id and what to say about it. */
export interface FieldProblem {
  readonly field: string
  readonly words: string
}

/** A field of one line, 44 pixels tall at least, with a destructive border while it is invalid. */
export const FIELD_CLASS = 'min-h-11 aria-invalid:border-destructive'

/** The one primary button color: navy, as on Suggest a club and the club page. */
export const PRIMARY_BUTTON = 'bg-ink text-ground hover:bg-ink hover:opacity-90'

/** The id of the words under a field. */
export const errorId = (field: string) => `${field}-error`

/** The attributes that tie a field to its words, for the field to spread on its input. */
export function invalidProps(problems: readonly FieldProblem[], field: string): { 'aria-invalid'?: true; 'aria-describedby'?: string } {
  return problems.some((p) => p.field === field) ? { 'aria-invalid': true, 'aria-describedby': errorId(field) } : {}
}

/** Moves the focus to a field by its id. */
export function focusField(field: string): void {
  document.getElementById(field)?.focus()
}

/** The rule the browser applies to an email field (the HTML standard's), so a form that turns off the browser's bubble keeps the same rule. */
const EMAIL_RULE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/

/** True when text is an email address by the browser's own rule. */
export function isEmailAddress(text: string): boolean {
  return EMAIL_RULE.test(text)
}
