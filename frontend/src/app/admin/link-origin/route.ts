import { networkInterfaces } from "node:os";
import { NextResponse, type NextRequest } from "next/server";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * GET /admin/link-origin — the address QR codes and staff sign-in links should point to.
 *
 * - `PUBLIC_SITE_URL` (server environment), when set, always wins: use it for a real domain or a fixed address.
 * - Otherwise, when the admin panel is open on localhost, this computer's network address with the same port
 *   (e.g. http://192.168.0.59:3000), so phones on the same Wi-Fi can open the links while the PC keeps using localhost.
 * - Otherwise `null`: the address the panel is open on is already reachable by phones, so the browser uses it.
 */
export function GET(request: NextRequest) {
  const configured = process.env.PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (configured) return reply(configured, "configured");

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  let url: URL;
  try {
    url = new URL(`${request.nextUrl.protocol}//${host}`);
  } catch {
    return reply(null, null);
  }
  if (!LOCAL_HOSTS.has(url.hostname)) return reply(null, null);

  const address = networkAddress();
  return address ? reply(`${url.protocol}//${address}${url.port ? `:${url.port}` : ""}`, "network") : reply(null, null);
}

function reply(origin: string | null, source: "configured" | "network" | null) {
  return NextResponse.json({ origin, source }, { headers: { "Cache-Control": "no-store" } });
}

/** This computer's IPv4 address on the local network, preferring real adapters over virtual ones (VPN, WSL, VMs). */
function networkAddress(): string | null {
  const candidates = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    (list ?? [])
      .filter((i) => i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254."))
      .map((i) => ({ name, address: i.address })),
  );
  const isPrivate = (a: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a);
  const isVirtual = (n: string) => /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Docker|vbox|Loopback|Bluetooth|Tailscale|ZeroTier|tun|tap/i.test(n);
  const best =
    candidates.find((c) => isPrivate(c.address) && !isVirtual(c.name)) ??
    candidates.find((c) => isPrivate(c.address)) ??
    candidates[0];
  return best?.address ?? null;
}
