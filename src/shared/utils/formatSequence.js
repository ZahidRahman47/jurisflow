// formatSequence("INV", 2026, 7) => "INV-2026-0007"
export default function formatSequence(prefix, year, seq) {
  return [prefix, year, String(seq).padStart(4, "0")].filter(Boolean).join("-");
}
