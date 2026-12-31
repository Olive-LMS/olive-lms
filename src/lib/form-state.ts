/**
 * What a server action answers a form with.
 *
 * `error` says why nothing was saved. `done` says that it was, in words worth
 * announcing. `values` carries back what was typed, minus secrets, for a form
 * that is rebuilt from the answer.
 */
export type FormState = { error?: string; done?: string; values?: Record<string, string> }

export type FormAction = (previous: FormState, form: FormData) => Promise<FormState>
