export function splitEqual(
  totalPaise: number,
  count: number
): number[] {
  if (
    !Number.isSafeInteger(totalPaise) ||
    totalPaise <= 0
  ) {
    throw new Error("Invalid expense amount");
  }

  if (
    !Number.isSafeInteger(count) ||
    count <= 0
  ) {
    throw new Error("Invalid participant count");
  }

  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;

  return Array.from(
    { length: count },
    (_, i) => base + (i < remainder ? 1 : 0)
  );
}
