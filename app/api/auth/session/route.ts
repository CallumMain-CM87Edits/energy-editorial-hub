import { NextRequest, NextResponse } from "next/server";
import { getRequestContext } from "@cloudflare/next-on-pages";
import {
  SESSION_COOKIE_NAME,
  verifySharedSessionCookie,
} from "@/lib/shared-auth";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  let authSecret = process.env.AUTH_SECRET;
  try {
    const ctx = getRequestContext();
    const env = ctx.env as { AUTH_SECRET?: string };
    if (env?.AUTH_SECRET) {
      authSecret = env.AUTH_SECRET;
    }
  } catch {
    // Fallback to process.env.AUTH_SECRET
  }

  const cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = await verifySharedSessionCookie(cookieVal, authSecret);

  if (!user) {
    return NextResponse.json(
      {
        authenticated: false,
        authConfigured: Boolean(authSecret),
        user: null,
      },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      authConfigured: true,
      user,
    },
    { status: 200 }
  );
}
