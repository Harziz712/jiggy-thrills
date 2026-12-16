"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { socialEnabled, useSocial, type Social } from "@/lib/social";
import { sfx } from "@/lib/sfx";

const Ctx = createContext<Social | null>(null);
/** Who is talking / in voice, for scoreboard glows. Empty outside an online room. */
export const useRoomSocial = () => useContext(Ctx);

const EMOJI = ["😂", "🔥", "👏", "😮", "😭", "💀", "🙏", "❤️"];
const PHRASES = ["Wahala!", "Na wa o", "Oya play!", "You dey whine me", "No vex", "GG", "Too sharp!", "Ehen!"];

export function SocialRoom({ code, me, children }: { code: string; me: { id: string; name: string }; children: ReactNode }) {
  const social = useSocial(code, me);
  return (
    <Ctx.Provider value={socialEnabled ? social : null}>
      {children}
      {socialEnabled && <Dock s={social} meId={me.id} />}
    </Ctx.Provider>
  );
}

function Dock({ s, meId }: { s: Social; meId: string }) {
  const [tray, setTray] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState("");
  const inVoice = Object.values(s.members).filter((m) => m.voice);
  const talking = s.speaking.has(meId);
  const say = (t: string, kind: "emoji" | "chat") => { if (s.send(t, kind)) { sfx.tap(); setTray(false); setText(""); } };
  return (
    <>
      {/* floating messages */}
      <div className="bubbles" aria-live="polite">
        <AnimatePresence>
          {s.bubbles.map((b) => (
            <motion.div key={b.key} className={"bub " + b.kind + (b.from === meId ? " mine" : "")} initial={{ y: 40, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -60, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
              <small>{b.from === meId ? "You" : b.name}</small>
              <span>{b.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="dock">
        <motion.button className={"fab" + (tray ? " on" : "")} whileTap={{ scale: 0.9 }} onClick={() => { setTray((t) => !t); setSheet(false); }} aria-label="Reactions and chat">😀</motion.button>
        {s.inVoice ? (
          <motion.button className={"fab mic live" + (s.muted ? " muted" : "") + (talking ? " talking" : "")} whileTap={{ scale: 0.9 }}
            onClick={() => { setSheet((x) => !x); setTray(false); }} aria-label="Voice controls">
            {s.muted ? "🔇" : "🎙️"}{inVoice.length > 1 && <i>{inVoice.length}</i>}
          </motion.button>
        ) : (
          <motion.button className="fab mic" whileTap={{ scale: 0.9 }} disabled={s.joining} onClick={() => s.join()} aria-label="Join voice chat">
            {s.joining ? "…" : "🎙️"}{inVoice.length > 0 && <i>{inVoice.length}</i>}
          </motion.button>
        )}
      </div>

      <AnimatePresence>
        {tray && (
          <motion.div className="tray" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>
            <div className="emojis">{EMOJI.map((e) => <button key={e} onClick={() => say(e, "emoji")} aria-label={`Send ${e}`}>{e}</button>)}</div>
            <div className="phrases">{PHRASES.map((p) => <button key={p} onClick={() => say(p, "chat")}>{p}</button>)}</div>
            <form onSubmit={(e) => { e.preventDefault(); say(text, "chat"); }}>
              <input value={text} maxLength={80} onChange={(e) => setText(e.target.value)} placeholder="Say something…" aria-label="Chat message" />
              <button className="btn gold" type="submit" disabled={!text.trim()}>Send</button>
            </form>
            {s.log.length > 0 && <div className="chatlog">{s.log.slice(-8).map((b) => <p key={b.key}><b>{b.from === meId ? "You" : b.name}:</b> {b.text}</p>)}</div>}
          </motion.div>
        )}
        {sheet && s.inVoice && (
          <motion.div className="tray" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>
            <h4>Voice chat</h4>
            <ul className="vlist">
              {inVoice.map((m) => (
                <li key={m.id} className={s.speaking.has(m.id) ? "talking" : ""}><span className="dot" />{m.id === meId ? "You" : m.name}{m.muted ? " · muted" : ""}</li>
              ))}
            </ul>
            {inVoice.length <= 1 && <p className="hint">Waiting for friends to tap 🎙️ and join.</p>}
            <div className="row">
              <button className="btn" onClick={s.toggleMute}>{s.muted ? "Unmute" : "Mute"}</button>
              <button className="btn" onClick={() => { s.leave(); setSheet(false); }}>Leave voice</button>
            </div>
          </motion.div>
        )}
        {s.voiceErr && !s.inVoice && (
          <motion.p className="vtoast" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{s.voiceErr}</motion.p>
        )}
      </AnimatePresence>
    </>
  );
}
