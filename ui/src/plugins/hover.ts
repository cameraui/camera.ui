const HOVER_CLASS = 'cui-hover';
const HOVER_PSEUDO = /:hover(?![\w-])/g;
const GATED_HOVER = `:hover:where(.${HOVER_CLASS} *)`;
const PRESSED_ON_TOUCH = `:active:where(button, a, [role='button']):where(:root:not(.${HOVER_CLASS}) *)`;

const gatedSheets = new WeakSet<CSSStyleSheet>();

let anyHover: MediaQueryList | undefined;

export function installHoverGate(): void {
  anyHover = window.matchMedia('(any-hover: hover)');
  setHover(anyHover.matches);

  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  document.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
  document.addEventListener('load', gateStyleSheets, { capture: true });
  document.addEventListener('touchstart', () => {}, { passive: true });

  gateStyleSheets();
  new MutationObserver(gateStyleSheets).observe(document.head, { childList: true, subtree: true, characterData: true });
}

export function hoverActive(): boolean {
  return !anyHover || document.documentElement.classList.contains(HOVER_CLASS);
}

function setHover(on: boolean): void {
  document.documentElement.classList.toggle(HOVER_CLASS, on);
}

function onPointerDown(event: PointerEvent): void {
  if (event.pointerType === 'touch') setHover(false);
}

function onPointerMove(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && (event.movementX || event.movementY) && anyHover?.matches) setHover(true);
}

function gateStyleSheets(): void {
  for (const sheet of Array.from(document.styleSheets)) gateSheet(sheet);
}

function gateSheet(sheet: CSSStyleSheet): void {
  if (gatedSheets.has(sheet)) return;
  let rules: CSSRuleList;
  try {
    rules = sheet.cssRules;
  } catch {
    return;
  }
  gatedSheets.add(sheet);
  const owner = sheet.ownerNode;
  gateRules(rules, !(owner instanceof HTMLElement && owner.dataset.primevueStyleId));
}

function gateRules(rules: CSSRuleList, pressed: boolean): void {
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule && rule.selectorText.includes(':hover') && !rule.selectorText.includes(HOVER_CLASS)) {
      rule.selectorText = gateSelector(rule.selectorText, pressed);
    }
    if (rule instanceof CSSImportRule && rule.styleSheet) gateSheet(rule.styleSheet);
    else if ('cssRules' in rule && rule.cssRules instanceof CSSRuleList) gateRules(rule.cssRules, pressed);
  }
}

function gateSelector(selector: string, pressed: boolean): string {
  const gated = selector.replace(HOVER_PSEUDO, GATED_HOVER);
  if (!pressed) return gated;
  const variants = splitSelectorList(selector)
    .filter((part) => part.includes(':hover') && !hoverInsideNot(part))
    .map((part) => part.replace(HOVER_PSEUDO, PRESSED_ON_TOUCH));
  return variants.length ? `${gated}, ${variants.join(', ')}` : gated;
}

function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '\\') i++;
    else if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(selector.slice(start).trim());
  return parts;
}

function hoverInsideNot(selector: string): boolean {
  const insideNot: boolean[] = [];
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (ch === '\\') i++;
    else if (ch === '(') insideNot.push(selector.endsWith(':not', i));
    else if (ch === ')') insideNot.pop();
    else if (selector.startsWith(':hover', i) && insideNot.includes(true)) return true;
  }
  return false;
}
