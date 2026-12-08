export interface CuiFloatingButtonGroupProps {
  direction?: 'vertical' | 'horizontal';
  side?: 'left' | 'right';
  offset?: string;
  contained?: boolean;
  scrollY?: number;
  list?: HTMLElement | null;
  forceVisible?: boolean;
  hidden?: boolean;
}
