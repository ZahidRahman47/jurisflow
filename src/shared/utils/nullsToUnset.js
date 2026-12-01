export default function nullsToUnset(updates) {
  return Object.fromEntries(
    Object.entries(updates).map(([key, value]) => [key, value === null ? undefined : value])
  );
}
