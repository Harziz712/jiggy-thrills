"use client";
/**
 * Realtime transport for online rooms.
 * Uses Supabase Realtime broadcast when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set,
 * otherwise falls back to a direct peer-to-peer connection (PeerJS / WebRTC) with the host's phone.
 */
export type NetStatus = "connecting" | "open" | "reconnecting" | "error";
export interface Msg { t: string; from: string; [k: string]: any }
export interface Transport { kind: "supabase" | "p2p"; send(msg: Msg): void; close(): void }

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const LOCAL_TEST = process.env.NEXT_PUBLIC_NET === "local"; // same-browser testing only
export const transportKind: "supabase" | "p2p" = SB_URL && SB_KEY ? "supabase" : "p2p";

export async function connect(code: string, isHost: boolean, onMsg: (m: Msg) => void, onStatus: (s: NetStatus) => void): Promise<Transport> {
  if (LOCAL_TEST) return local(code, onMsg, onStatus);
  return transportKind === "supabase" ? supabase(code, onMsg, onStatus) : p2p(code, isHost, onMsg, onStatus);
}

async function local(code: string, onMsg: (m: Msg) => void, onStatus: (s: NetStatus) => void): Promise<Transport> {
  const bc = new BroadcastChannel("jiggy-" + code);
  bc.onmessage = (e) => onMsg(e.data as Msg);
  setTimeout(() => onStatus("open"), 50);
  return { kind: "p2p", send: (m) => bc.postMessage(m), close: () => bc.close() };
}

async function supabase(code: string, onMsg: (m: Msg) => void, onStatus: (s: NetStatus) => void): Promise<Transport> {
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(SB_URL!, SB_KEY!, { realtime: { params: { eventsPerSecond: 30 } } });
  const ch = sb.channel("jiggy-" + code, { config: { broadcast: { self: false } } });
  ch.on("broadcast", { event: "m" }, ({ payload }) => onMsg(payload as Msg));
  onStatus("connecting");
  ch.subscribe((st) => {
    if (st === "SUBSCRIBED") onStatus("open");
    else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT") onStatus("reconnecting");
    else if (st === "CLOSED") onStatus("error");
  });
  return {
    kind: "supabase",
    send: (msg) => { ch.send({ type: "broadcast", event: "m", payload: msg }); },
    close: () => { sb.removeChannel(ch); },
  };
}

async function p2p(code: string, isHost: boolean, onMsg: (m: Msg) => void, onStatus: (s: NetStatus) => void): Promise<Transport> {
  const { Peer } = await import("peerjs");
  const hostId = "jiggythrills-" + code.toLowerCase();
  let closed = false;
  onStatus("connecting");

  if (isHost) {
    const conns = new Set<any>();
    let peer: any;
    const start = () => {
      peer = new Peer(hostId);
      peer.on("open", () => onStatus("open"));
      peer.on("connection", (c: any) => {
        c.on("open", () => conns.add(c));
        c.on("data", (d: any) => onMsg(d as Msg));
        c.on("close", () => conns.delete(c));
      });
      peer.on("disconnected", () => { if (!closed) { onStatus("reconnecting"); try { peer.reconnect(); } catch {} } });
      peer.on("error", (e: any) => {
        if (closed) return;
        onStatus("reconnecting");
        // the id can still be held for a few seconds after a refresh
        if (e?.type === "unavailable-id" || e?.type === "network" || e?.type === "server-error") { try { peer.destroy(); } catch {} setTimeout(() => !closed && start(), 3000); }
      });
    };
    start();
    return {
      kind: "p2p",
      send: (msg) => { for (const c of conns) { try { c.send(msg); } catch {} } },
      close: () => { closed = true; try { peer.destroy(); } catch {} },
    };
  }

  let conn: any = null, peer: any = null;
  const queue: Msg[] = [];
  const start = () => {
    peer = new Peer();
    peer.on("open", () => {
      conn = peer.connect(hostId, { reliable: true });
      conn.on("open", () => { onStatus("open"); while (queue.length) conn.send(queue.shift()); });
      conn.on("data", (d: any) => onMsg(d as Msg));
      conn.on("close", () => { if (!closed) { onStatus("reconnecting"); retry(); } });
    });
    peer.on("error", (e: any) => { if (closed) return; onStatus(e?.type === "peer-unavailable" ? "reconnecting" : "reconnecting"); retry(); });
  };
  let t: any = null;
  const retry = () => { if (t || closed) return; t = setTimeout(() => { t = null; try { peer?.destroy(); } catch {} start(); }, 2500); };
  start();
  return {
    kind: "p2p",
    send: (msg) => { if (conn?.open) conn.send(msg); else { queue.push(msg); if (queue.length > 20) queue.shift(); } },
    close: () => { closed = true; clearTimeout(t); try { peer?.destroy(); } catch {} },
  };
}

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newCode = () => Array.from({ length: 6 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join("");
