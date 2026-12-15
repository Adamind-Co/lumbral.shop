import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const PROTECTED_PREFIXES = [
  "/dashboard",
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
    "/dashboard",
    "/dashboard/:path*",
    "/overview/:path*",
    "/catalogo/:path*",
    "/menu/:path*",
    "/landing/:path*",
    "/analytics/:path*",
    "/configuraciones/:path*",
    "/settings/:path*",
    "/support/:path*",
    "/a/g/s/:path*",
    "/login",
    "/register",
    "/onboarding",
    "/mail/:path*",
  ],
};
