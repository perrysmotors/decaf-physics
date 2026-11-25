/** Takes `item` out of `list`, if it is there, as a Force out of a World's. */
export function removeFrom<T>(list: T[], item: T): void {
  const index = list.indexOf(item);
  if (index >= 0) list.splice(index, 1);
}
