import { NextResponse } from "next/server";

/**
 * Short-lived relay (TURN) credentials for voice chat, so calls connect on mobile networks
 * that block direct phone-to-phone audio. Secrets stay on the server.
 *  - Cloudflare: CF_TURN_KEY_ID + CF_TURN_API_TOKEN
 *  - Metered:    METERED_DOMAIN (e.g. yourapp.metered.live) + METERED_API_KEY
 * With neither set, phones fall back to public STUN only.
 */
export const dynamic = "force-dynamic";
const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];

export async function GET() {
  try {
    const { CF_TURN_KEY_ID: kid, CF_TURN_API_TOKEN: tok, METERED_DOMAIN: md, METERED_API_KEY: mk } = process.env;
    if (kid && tok) {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${kid}/credentials/generate-ice-servers`, {
        method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json" }, body: JSON.stringify({ ttl: 86400 }), cache: "no-store",
      });
      if (r.ok) {
        const j = await r.json();
        const ice = Array.isArray(j.iceServers) ? j.iceServers : [j.iceServers];
        return NextResponse.json({ iceServers: [...STUN, ...ice], relay: "cloudflare" }, { headers: { "Cache-Control": "no-store" } });
      }
    }
    if (md && mk) {
      const r = await fetch(`https://${md}/api/v1/turn/credentials?apiKey=${encodeURIComponent(mk)}`, { cache: "no-store" });
      if (r.ok) return NextResponse.json({ iceServers: [...STUN, ...(await r.json())], relay: "metered" }, { headers: { "Cache-Control": "no-store" } });
    }
  } catch { /* fall through to STUN */ }
  return NextResponse.json({ iceServers: STUN, relay: "none" }, { headers: { "Cache-Control": "no-store" } });
}
