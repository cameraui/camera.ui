const FIELDS = [
  '.p-inputtext',
  '.p-textarea',
  '.p-select',
  '.p-multiselect',
  '.p-autocomplete',
  '.p-inputnumber',
  '.p-datepicker',
  '.p-colorpicker',
  '.p-inputotp',
  '.p-toggleswitch',
  '.p-checkbox',
  '.p-radiobutton',
  '.p-selectbutton',
  '.p-togglebutton',
  '.p-slider',
].join();

const USABLE = '[data-cui-usable], .p-paginator';

export function lockFields(root: HTMLElement): () => void {
  lockWithin(root);

  const observer = new MutationObserver((mutations) => {
    for (const { type, target, addedNodes } of mutations) {
      // a control that was busy enables itself again
      if (type === 'attributes') lockWithin((target as HTMLElement).closest<HTMLElement>(FIELDS) ?? (target as HTMLElement));
      addedNodes.forEach((node) => node instanceof HTMLElement && lockWithin(node));
    }
  });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'tabindex'] });
  return () => observer.disconnect();
}

function lockWithin(node: HTMLElement): void {
  const fields = Array.from(node.querySelectorAll<HTMLElement>(FIELDS));
  if (node.matches(FIELDS)) fields.push(node);
  for (const field of fields) if (!field.closest(USABLE)) lock(field);
}

function lock(field: HTMLElement): void {
  field.dataset.cuiLocked = '';
  for (const element of [field, ...Array.from(field.querySelectorAll<HTMLElement>('input, textarea, button, [tabindex]'))]) {
    if ('disabled' in element) {
      if (!element.disabled) element.disabled = true;
    } else if (element.tabIndex >= 0) {
      element.tabIndex = -1;
      element.ariaDisabled = 'true';
    }
  }
}
