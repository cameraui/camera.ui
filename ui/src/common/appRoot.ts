let registered: HTMLElement | null = null;

export function setAppRootElement(el: HTMLElement | null): void {
  registered = el;
}

export function overlayRoot(): HTMLElement | 'body' {
  return registered ?? 'body';
}

export function appRootElement(): HTMLElement | null {
  return registered ?? document.getElementById('app');
}
