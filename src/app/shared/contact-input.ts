import { AbstractControl } from '@angular/forms';

export const PERSON_NAME_PATTERN = /^(?=.*\p{L})[\p{L}\p{M} .’'\-‐‑]+$/u;
export const PHONE_PATTERN = /^\+?(?:[ ()-]*\d){7,}[ ()-]*$/;
export const PHONE_MAX_LENGTH = 20;

export function cleanPersonName(value: string): string {
  return value.replace(/[^\p{L}\p{M} .’'\-‐‑]/gu, '');
}

export function cleanPhone(value: string): string {
  return value.replace(/[^0-9+ ()-]/g, '').trimStart().replace(/(?<!^)\+/g, '').slice(0, PHONE_MAX_LENGTH);
}

export function filterFormInput(event: Event, control: AbstractControl, clean: (value: string) => string): void {
  if ((event as InputEvent).isComposing) return;
  const input = event.target as HTMLInputElement;
  const value = clean(input.value);
  if (value === input.value) return;

  const caret = clean(input.value.slice(0, input.selectionStart ?? input.value.length)).length;
  input.value = value;
  control.setValue(value, { emitModelToViewChange: false });
  input.setSelectionRange(caret, caret);
}
