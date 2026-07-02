export function getCountryFromHeaders(headers: Headers): string {
  return headers.get("x-vercel-ip-country") ?? "";
}

export const BLOCKED_COUNTRIES = new Set(["US", "KR"]);

export function isGeoBlocked(country: string): boolean {
  return BLOCKED_COUNTRIES.has(country);
}
