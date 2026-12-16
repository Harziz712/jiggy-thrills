"use client";
/**
 * Voice chat (WebRTC, one connection per friend) and reactions/chat for online rooms,
 * carried over a Supabase Realtime channel: presence = who's here and in voice, broadcast = chat + call setup.
 */
import { useCallback, useEffect, useRef, useState } from "react";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL, SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const LOCAL_TEST = process.env.NEXT_PUBLIC_NET === "local";
export const socialEnabled = LOCAL_TEST || !!(SB_URL && SB_KEY);

/** Same-browser stand-in for a Supabase channel (presence + broadcast), used only for automated tests. */
class LocalChannel {
  bc: BroadcastChannel; hs: { type: string; ev: string; cb: (x: any) => void }[] = []; mem: Record<string, { meta: any; ts: number }> = {}; me = ""; meta: any = null; t: any;
  constructor(name: string, key: string) {
    this.me = key; this.bc = new BroadcastChannel(name);
    this.bc.onmessage = (e) => {
      const m = e.data;
      if (m.kind === "pres") { this.mem[m.key] = { meta: m.meta, ts: Date.now() }; this.fire("presence", "sync", {}); }
      else if (m.kind === "leave") { delete this.mem[m.key]; this.fire("presence", "sync", {}); }
      else this.fire("broadcast", m.event, { payload: m.payload });
    };
    this.t = setInterval(() => { if (this.meta) this.bc.postMessage({ kind: "pres", key: this.me, meta: this.meta }); const now = Date.now(); let ch = false; for (const k of Object.keys(this.mem)) if (now - this.mem[k].ts > 4000) { delete this.mem[k]; ch = true; } if (ch) this.fire("presence", "sync", {}); }, 800);
  }
  fire(type: string, ev: string, x: any) { this.hs.filter((h) => h.type === type && h.ev === ev).forEach((h) => h.cb(x)); }
  on(type: string, f: { event: string }, cb: (x: any) => void) { this.hs.push({ type, ev: f.event, cb }); return this; }
  subscribe(cb: (s: string) => void) { setTimeout(() => cb("SUBSCRIBED"), 30); return this; }
  track(meta: any) { this.meta = meta; this.bc.postMessage({ kind: "pres", key: this.me, meta }); this.fire("presence", "sync", {}); }
  presenceState() { const st: Record<string, any[]> = {}; for (const [k, v] of Object.entries(this.mem)) st[k] = [v.meta]; if (this.meta) st[this.me] = [this.meta]; return st; }
  send(m: { event: string; payload: any }) { this.bc.postMessage({ kind: "b", event: m.event, payload: m.payload }); }
  close() { clearInterval(this.t); this.bc.postMessage({ kind: "leave", key: this.me }); this.bc.close(); }
}

export interface Member { id: string; name: string; voice: boolean; muted: boolean }
export interface Bubble { key: string; from: string; name: string; text: string; kind: "emoji" | "chat" }
interface Peer { pc: RTCPeerConnection; polite: boolean; makingOffer: boolean; ignoreOffer: boolean; sid: string; rsid?: string; pending: RTCIceCandidateInit[]; audio?: HTMLAudioElement; analyser?: AnalyserNode; dog?: ReturnType<typeof setTimeout> }

const dbg = (...a: any[]) => { if (process.env.NEXT_PUBLIC_NET === "local") ((window as any).__jtLog ??= []).push(a.join(" ")); };
const plain = (d: RTCSessionDescription | null) => (d ? { type: d.type, sdp: d.sdp } : null);
let sbClient: any = null;
async function supa() { if (!sbClient) { const { createClient } = await import("@supabase/supabase-js"); sbClient = createClient(SB_URL!, SB_KEY!, { realtime: { params: { eventsPerSecond: 40 } } }); } return sbClient; }

export function useSocial(code: string, me: { id: string; name: string }) {
  const [members, setMembers] = useState<Record<string, Member>>({});
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [log, setLog] = useState<Bubble[]>([]);
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [inVoice, setInVoice] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voiceErr, setVoiceErr] = useState("");
  const [joining, setJoining] = useState(false);
  const ch = useRef<any>(null), ready = useRef(false);
  const peers = useRef(new Map<string, Peer>());
  const local = useRef<MediaStream | null>(null), localAnalyser = useRef<AnalyserNode | null>(null);
  const ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const actx = useRef<AudioContext | null>(null);
  const voiceRef = useRef(false), mutedRef = useRef(false), membersRef = useRef(members);
  membersRef.current = members;
  const lastSent = useRef(0);
  const gone = useRef(new Map<string, number>());
  const reconcileRef = useRef<() => void>(() => {});

  const track = useCallback(() => { if (ready.current) ch.current?.track({ name: me.name, voice: voiceRef.current, muted: mutedRef.current }); }, [me.name]);
  const signal = (to: string, data: any) => { dbg("send", to.slice(0, 4), data.desc ? data.desc.type : "cand", peers.current.get(to)?.sid); return ch.current?.send({ type: "broadcast", event: "sig", payload: { from: me.id, to, sid: peers.current.get(to)?.sid, ...data } }); };

  const analyse = (stream: MediaStream) => {
    try {
      actx.current ??= new (window.AudioContext || (window as any).webkitAudioContext)();
      const src = actx.current.createMediaStreamSource(stream), an = actx.current.createAnalyser(); an.fftSize = 512; src.connect(an); return an;
    } catch { return undefined; }
  };

  const closePeer = (id: string) => {
    const p = peers.current.get(id); if (!p) return;
    clearTimeout(p.dog);
    try { p.pc.close(); } catch {}
    p.audio?.remove(); peers.current.delete(id);
  };

  const makePeer = useCallback((id: string) => {
    const existing = peers.current.get(id); if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: ice.current });
    const peer: Peer = { pc, polite: me.id > id, makingOffer: false, ignoreOffer: false, sid: Math.random().toString(36).slice(2, 10), pending: [] };
    peers.current.set(id, peer);
    local.current?.getTracks().forEach((t) => pc.addTrack(t, local.current!));
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      if (!peer.audio) { const a = document.createElement("audio"); a.autoplay = true; (a as any).playsInline = true; a.style.display = "none"; document.body.appendChild(a); peer.audio = a; }
      peer.audio.srcObject = stream; peer.audio.play().catch(() => {});
      peer.analyser = analyse(stream);
    };
    pc.onicecandidate = (e) => { if (e.candidate) signal(id, { cand: e.candidate.toJSON() }); };
    pc.onnegotiationneeded = async () => {
      // exactly one side of each pair starts the call, so offers never cross
      if (me.id > id) return;
      try { peer.makingOffer = true; await pc.setLocalDescription(); signal(id, { desc: plain(pc.localDescription) }); }
      catch {} finally { peer.makingOffer = false; }
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") pc.restartIce?.(); };
    peer.dog = setTimeout(() => {
      if (peers.current.get(id) !== peer || pc.connectionState === "connected" || !voiceRef.current) return;
      // still not talking after 12s: the lower id starts a fresh call (the other side follows on the new session id)
      if (me.id < id) { closePeer(id); makePeer(id); }
    }, 12000);
    return peer;
  }, [me.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSignal = useCallback(async (m: any) => {
    if (m.to !== me.id || !voiceRef.current) return;
    let peer = makePeer(m.from);
    dbg("recv", m.from.slice(0, 4), m.desc ? m.desc.type : "cand", "sid", m.sid, "rsid", peer.rsid, "state", peer.pc.signalingState, "making", peer.makingOffer, "polite", peer.polite);
    // the other phone restarted its side of the call (rejoined or reloaded): start ours fresh too
    if (m.desc?.type === "offer" && peer.rsid && m.sid && peer.rsid !== m.sid) { closePeer(m.from); peer = makePeer(m.from); }
    if (m.sid && m.desc) peer.rsid = m.sid;
    const pc = peer.pc;
    try {
      if (m.desc) {
        const collision = m.desc.type === "offer" && (peer.makingOffer || pc.signalingState !== "stable");
        peer.ignoreOffer = !peer.polite && collision;
        if (peer.ignoreOffer) return;
        await pc.setRemoteDescription(m.desc);
        // network details that arrived early can be used now
        for (const c of peer.pending.splice(0)) { try { await pc.addIceCandidate(c); } catch {} }
        if (m.desc.type === "offer") { await pc.setLocalDescription(); signal(m.from, { desc: plain(pc.localDescription) }); }
      } else if (m.cand) {
        if (m.sid && peer.rsid && m.sid !== peer.rsid) return; // from an old call
        if (!pc.remoteDescription) { peer.pending.push(m.cand); return; }
        try { await pc.addIceCandidate(m.cand); } catch (e) { if (!peer.ignoreOffer) throw e; }
      }
    } catch { /* a later renegotiation or ICE restart recovers */ }
  }, [me.id, makePeer]); // eslint-disable-line react-hooks/exhaustive-deps

  // connect to everyone else in voice; drop anyone who left
  const reconcile = useCallback(() => {
    if (!voiceRef.current) return;
    const ms = membersRef.current;
    for (const id of Object.keys(ms)) if (id !== me.id && ms[id].voice) {
      // adding our mic triggers an offer from both sides; the "polite" phone yields if they cross
      makePeer(id);
    }
    // only hang up on someone who has really gone (presence can blink on weak networks)
    const now = Date.now();
    for (const id of [...peers.current.keys()]) {
      if (ms[id]?.voice) { gone.current.delete(id); continue; }
      const since = gone.current.get(id) ?? now; gone.current.set(id, since);
      if (ms[id] && !ms[id].voice) { closePeer(id); gone.current.delete(id); }
      else if (now - since > 6000) { closePeer(id); gone.current.delete(id); }
      else setTimeout(() => reconcileRef.current(), 6500);
    }
  }, [me.id, makePeer]);
  reconcileRef.current = reconcile;

  useEffect(() => {
    if (!socialEnabled || !me.id) return;
    let alive = true;
    (async () => {
      const c: any = LOCAL_TEST ? new LocalChannel("jiggy-social-" + code, me.id) : (await supa()).channel("jiggy-social-" + code, { config: { broadcast: { self: false }, presence: { key: me.id } } });
      if (!alive) return;
      if (LOCAL_TEST) (window as any).__jtPeers = peers.current;
      c.on("presence", { event: "sync" }, () => {
        const st = c.presenceState(), next: Record<string, Member> = {};
        for (const [id, metas] of Object.entries(st) as [string, any[]][]) { const m = metas[metas.length - 1]; next[id] = { id, name: m.name, voice: !!m.voice, muted: !!m.muted }; }
        membersRef.current = next; setMembers(next); reconcile();
      });
      c.on("broadcast", { event: "r" }, ({ payload }: any) => {
        const b: Bubble = { key: payload.from + Date.now() + Math.random(), from: payload.from, name: String(payload.name).slice(0, 16), text: String(payload.text).slice(0, 80), kind: payload.kind === "emoji" ? "emoji" : "chat" };
        setBubbles((x) => [...x.slice(-5), b]); setLog((l) => [...l.slice(-40), b]);
        setTimeout(() => setBubbles((x) => x.filter((y) => y.key !== b.key)), 4200);
      });
      c.on("broadcast", { event: "sig" }, ({ payload }: any) => onSignal(payload));
      c.subscribe((s: string) => { if (s === "SUBSCRIBED") { ready.current = true; track(); } });
      ch.current = c;
    })();
    return () => { alive = false; leave(); ready.current = false; if (ch.current) { if (ch.current instanceof LocalChannel) ch.current.close(); else sbClient?.removeChannel(ch.current); ch.current = null; } };
  }, [code, me.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { track(); }, [me.name, track]);

  // who is talking right now (local mic + each friend)
  useEffect(() => {
    if (!inVoice) { setSpeaking(new Set()); return; }
    const buf = new Uint8Array(256);
    const level = (an?: AnalyserNode) => { if (!an) return 0; an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) * (v - 128); return Math.sqrt(s / buf.length); };
    const id = setInterval(() => {
      const on = new Set<string>();
      if (!mutedRef.current && level(localAnalyser.current ?? undefined) > 6) on.add(me.id);
      peers.current.forEach((p, pid) => { if (level(p.analyser) > 6) on.add(pid); });
      setSpeaking((old) => (old.size === on.size && [...on].every((x) => old.has(x)) ? old : on));
    }, 160);
    return () => clearInterval(id);
  }, [inVoice, me.id]);

  const join = useCallback(async () => {
    if (voiceRef.current || joining) return;
    setJoining(true); setVoiceErr("");
    try {
      try { const r = await fetch("/api/turn", { cache: "no-store" }); const j = await r.json(); if (j.iceServers?.length) ice.current = j.iceServers; } catch {}
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      local.current = stream; localAnalyser.current = analyse(stream) ?? null;
      actx.current?.resume?.();
      voiceRef.current = true; mutedRef.current = false; setMuted(false); setInVoice(true); track(); reconcile();
    } catch (e: any) {
      setVoiceErr(e?.name === "NotAllowedError" ? "Microphone blocked. Allow it in your browser settings to talk." : "Couldn't start the microphone.");
    } finally { setJoining(false); }
  }, [joining, reconcile, track]); // eslint-disable-line react-hooks/exhaustive-deps

  function leave() {
    voiceRef.current = false; setInVoice(false);
    for (const id of [...peers.current.keys()]) closePeer(id);
    local.current?.getTracks().forEach((t) => t.stop()); local.current = null; localAnalyser.current = null;
    track();
  }
  const toggleMute = useCallback(() => {
    const m = !mutedRef.current; mutedRef.current = m; setMuted(m);
    local.current?.getAudioTracks().forEach((t) => (t.enabled = !m)); track();
  }, [track]);

  const send = useCallback((text: string, kind: "emoji" | "chat") => {
    const t = text.trim().slice(0, 80); if (!t || !ch.current) return false;
    const now = Date.now(); if (now - lastSent.current < 700) return false; lastSent.current = now;
    const payload = { from: me.id, name: me.name, text: t, kind };
    ch.current.send({ type: "broadcast", event: "r", payload });
    const b: Bubble = { key: me.id + now, ...payload };
    setBubbles((x) => [...x.slice(-5), b]); setLog((l) => [...l.slice(-40), b]);
    setTimeout(() => setBubbles((x) => x.filter((y) => y.key !== b.key)), 4200);
    return true;
  }, [me.id, me.name]);

  return { members, bubbles, log, speaking, inVoice, muted, joining, voiceErr, join, leave, toggleMute, send };
}
export type Social = ReturnType<typeof useSocial>;
