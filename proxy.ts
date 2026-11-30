import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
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
