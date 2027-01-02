/** Swaps an item with the one `offset` places away. The target must be in range. */
export function moveItem<T>(items: T[], index: number, offset: number) {
  const next = [...items];
  const target = index + offset;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
