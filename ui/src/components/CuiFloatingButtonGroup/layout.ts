export function fabEdgeOffset(side: 'left' | 'right'): string {
  return `calc(1.25rem + var(--safe-area-inset-${side}))`;
}

export const fabBarGroups = shallowRef<HTMLElement[]>([]);
