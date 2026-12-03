import { auth } from "@/lib/auth";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const token = requestUrl.searchParams.get("token") || requestUrl.searchParams.get("code");

  if (token) {
    try {
      await auth.api.verifyEmail({
        query: { token },
        headers: request.headers,
      });
      return NextResponse.redirect(new URL("/mail/confirmed?verified=true", request.url));
    } catch (error) {
      console.error("Email verification error:", error);
    }
  }

  return NextResponse.redirect(new URL("/login?error=invalid_confirmation_code", request.url));
}
