"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { GAMES } from "@/games";
import { prefs } from "@/lib/store";
import { Art } from "./Art";
import { getQuality, setQuality, isMuted, setMuted, type Quality } from "@/lib/sfx";

const Hero3D = dynamic(() => import("./Hero3D"), { ssr: false });

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [bot, setBot] = useState("Sabi");
  const [rec, setRec] = useState<Record<string, { w: number; l: number }>>({});
  const [code, setCode] = useState("");
  const [q, setQ] = useState<Quality>("auto");
  const [mute, setMute] = useState(false);
  useEffect(() => { setName(prefs.name()); setBot(prefs.bot()); setRec(prefs.record()); setQ(getQuality()); setMute(isMuted()); }, []);

  return (
    <main className="home">
      <section className="hero">
        <div className="hero3d"><Hero3D /></div>
        <motion.div className="hero-copy" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6 }}>
          <h1 className="logo">Jiggy<span>Thrills</span></h1>
          <p className="lead">Ten party games. Beat the bot, pass the phone around, or send a link and play your friends live from anywhere.</p>
          <form className="join" onSubmit={(e) => { e.preventDefault(); if (code.trim().length >= 4) router.push(`/room/${code.trim().toUpperCase()}`); }}>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Have a room code?" maxLength={8} aria-label="Room code" />
            <button className="btn gold" type="submit">Join</button>
          </form>
          <Link className="btn lb-link" href="/leaderboard">♛ Leaderboard</Link>
        </motion.div>
      </section>

      <section className="grid">
        {GAMES.map((g, i) => (
          <motion.div key={g.id} initial={{ y: 40, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ delay: (i % 4) * 0.06 }} whileHover={{ y: -6, rotate: i % 2 ? 0.6 : -0.6 }}>
            <Link href={`/play/${g.id}`} className="gc" style={{ ["--a" as any]: g.accent }}>
              <Art id={g.id} />
              <div className="t">
                <h3>{g.name}</h3>
                <p>{g.tag}</p>
                <div className="meta">
                  <span>{g.min === g.max ? `${g.min} players` : `${g.min}–${g.max} players`}</span>
                  {rec[g.id] && <span className="rec">You {rec[g.id].w}–{rec[g.id].l} {bot}</span>}
                </div>
              </div>
            </Link>
          </motion.div>
        ))}
      </section>

      <section className="me">
        <label>Your name<input value={name} maxLength={12} placeholder="You" onChange={(e) => { setName(e.target.value); prefs.setName(e.target.value.trim()); }} /></label>
        <label>Bot&apos;s name<input value={bot} maxLength={12} onChange={(e) => { setBot(e.target.value); prefs.setBot(e.target.value.trim() || "Sabi"); }} /></label>
        <small>The bot is your rival in solo games. Call it whatever you like.</small>
        <div className="setting"><b>3D quality</b>
          <div className="seg">{([["auto", "Auto"], ["full", "Full glass"], ["lite", "Lite"]] as [Quality, string][]).map(([v, l]) => <button key={v} aria-pressed={q === v} onClick={() => { setQ(v); setQuality(v); }}>{l}</button>)}</div>
        </div>
        <div className="setting"><b>Sound &amp; vibration</b>
          <div className="seg">{[["on", "On"], ["off", "Off"]].map(([v, l]) => <button key={v} aria-pressed={(v === "off") === mute} onClick={() => { setMute(v === "off"); setMuted(v === "off"); }}>{l}</button>)}</div>
        </div>
      </section>
      <footer className="foot">Jiggy Thrills · made for one phone, a room full of people, or friends far away.</footer>
    </main>
  );
}
