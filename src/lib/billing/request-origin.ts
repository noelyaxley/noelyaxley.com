// Native form POSTs on a no-referrer page may send an opaque Origin.
// Fetch Metadata is browser-controlled and distinguishes these from cross-site POSTs.
export function isBillingOrigin(request: Request, baseUrl: string): boolean {
  const origin = request.headers.get("origin");
  return origin === new URL(baseUrl).origin ||
    (origin === "null" && request.headers.get("sec-fetch-site") === "same-origin");
}
