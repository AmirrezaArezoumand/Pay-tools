let clock: () => Date = () => new Date();

/** Current time as ISO UTC string — the only time source for createdAt/updatedAt. */
export function nowISO(): string {
  return clock().toISOString();
}

/** Tests only. */
export function setClock(fn: () => Date): void {
  clock = fn;
}
