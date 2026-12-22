const ATTEMPTS = 10;
const STEP_MS = 100;

export async function settleSafeArea(): Promise<boolean> {
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!viewport || hasInsets()) return false;

  const content = viewport.content;
  for (let attempt = 0; attempt < ATTEMPTS && !hasInsets(); attempt++) {
    viewport.content = content.replace('viewport-fit=cover', 'viewport-fit=auto');
    await wait(STEP_MS);
    viewport.content = content;
    await wait(STEP_MS);
  }
  return true;
}

function hasInsets(): boolean {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(probe);
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(probe);
  probe.remove();
  return [paddingTop, paddingRight, paddingBottom, paddingLeft].some((inset) => parseFloat(inset) > 0);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
