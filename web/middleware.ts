import { NextRequest, NextResponse } from "next/server";

const BLOCKED = new Set(["US", "KR"]);

export function middleware(req: NextRequest) {
  const country =
    (req as NextRequest & { geo?: { country?: string } }).geo?.country ??
    req.headers.get("x-vercel-ip-country") ??
    "";
  if (BLOCKED.has(country)) {
    return NextResponse.redirect(new URL("/legal/restricted", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/vault/:path*", "/api/:path*"] };
