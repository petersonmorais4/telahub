/** Provider versions may use either redirect field. Never emit tokens or raw errors. */
export function consentRedirect(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const target = record["redirect_url"] ?? record["redirect_to"];
  return typeof target === "string" && target.length > 0 ? target : null;
}