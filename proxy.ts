import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { resolveCanonicalRedirectUrl } from "@/lib/routing/canonical-host";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/onboarding",
  "/overview",
  "/catalogo",
  "/menu",
  "/landing",
  "/analytics",
  "/configuraciones",
  "/settings",
  "/support",
  "/a/g/s",
];

export async function proxy(request: NextRequest) {
  const hostHeader =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  const canonicalTarget = resolveCanonicalRedirectUrl(request.nextUrl, hostHeader);
  if (canonicalTarget) {
    return NextResponse.redirect(canonicalTarget, 308);
  }

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected) {
    const sessionCookie = getSessionCookie(request);
    if (!sessionCookie) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirect", pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|images/|fonts/|android-chrome-|apple-touch-icon|site\\.webmanifest|api/health).*)",
  ],
};
