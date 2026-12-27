import { formatNumber } from '@/common/format.js';

export function installDecimalInput(): void {
  document.addEventListener('keypress', onKeyPress, { capture: true });
  document.addEventListener('beforeinput', onBeforeInput, { capture: true });
}

function decimalSeparator(): string {
  return formatNumber(1.1).charAt(1);
}

function numberField(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.closest('.p-inputnumber') !== null;
}

function otherSeparator(text: string | null): boolean {
  return (text === '.' || text === ',') && text !== decimalSeparator();
}

function onKeyPress(event: KeyboardEvent): void {
  if (!numberField(event.target) || !otherSeparator(event.key)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  event.target.dispatchEvent(new KeyboardEvent('keypress', { key: decimalSeparator(), bubbles: true, cancelable: true }));
}

function onBeforeInput(event: InputEvent): void {
  if (event.inputType !== 'insertText' || !numberField(event.target) || !otherSeparator(event.data)) return;
  event.preventDefault();
  const input = event.target;
  input.setRangeText(decimalSeparator(), input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length, 'end');
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
