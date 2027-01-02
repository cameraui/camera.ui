import { uuidv4 } from '@camera.ui/common/utils';

const KEY = 'cui.browserId';

export const BROWSER_HEADER = { 'X-Cui-Browser': browserId() };

function browserId(): string {
  const stored = localStorage.getItem(KEY);
  if (stored) return stored;

  const id = uuidv4();
  localStorage.setItem(KEY, id);
  return id;
}
