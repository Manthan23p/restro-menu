import { NextResponse, type NextRequest } from "next/server";
import { ROLE_HOME, isRole } from "@/lib/roles";

const API_URL = (process.env.API_URL ?? "http://localhost:5080").replace(/\/$/, "");

// Sign-in tokens are 8–128 URL-safe characters (the admin's own, or a staff member's 32-character one);
// anything else is just an unknown path.
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{8,128}$/;

/**
 * GET /{token} — the admin link and every staff sign-in link.
 * The token is checked server-side by the API (never in the browser). On success the API's HttpOnly,
 * SameSite=Strict session cookie is forwarded and the browser is redirected to the role's own clean URL
 * (/admin, /cashier, /kitchen or /waiter), so the token does not stay in the address bar, and no page is
 * rendered that could leak it via Referer.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/[token]">) {
  const { token } = await ctx.params;
  const home = new URL("/", request.url);

  if (!TOKEN_SHAPE.test(token)) {
    return noStore(NextResponse.redirect(home, 303));
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) headers["X-Forwarded-For"] = forwardedFor; // lets the API rate-limit per client

  let apiResponse: Response;
  try {
    apiResponse = await fetch(`${API_URL}/api/admin/auth/login`, {
      method: "POST",
      headers,
      body: JSON.stringify({ token }),
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return noStore(new NextResponse("The restaurant server is not reachable. Please try again shortly.", { status: 502 }));
  }

  if (apiResponse.status === 429) {
    return noStore(new NextResponse("Too many attempts. Please wait a minute and try again.", { status: 429 }));
  }

  if (!apiResponse.ok) {
    // Wrong token: behave like any unknown address and go to the home page.
    return noStore(NextResponse.redirect(home, 303));
  }

  const { role } = ((await apiResponse.json().catch(() => ({}))) ?? {}) as { role?: unknown };
  const response = NextResponse.redirect(new URL(isRole(role) ? ROLE_HOME[role] : "/admin", request.url), 303);
  for (const cookie of apiResponse.headers.getSetCookie()) {
    response.headers.append("Set-Cookie", cookie);
  }
  return noStore(response);
}

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
