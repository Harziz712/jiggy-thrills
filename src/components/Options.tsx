"use client";
import { motion } from "framer-motion";
import type { GameDef, Opts } from "@/lib/types";
import { sfx } from "@/lib/sfx";

/** Visual pickers for a game's setup choices. Read-only for guests in an online room. */
export function OptionPickers({ game, opts, onChange, readOnly }: { game: GameDef; opts: Opts; onChange?: (o: Opts) => void; readOnly?: boolean }) {
  if (!game.options?.length) return null;
  return (
    <div className="opts-grid">
      {game.options.map((sp) => {
        const cur = sp.choices.find((c) => c.v === opts[sp.key]) ?? sp.choices[0];
        if (sp.kind === "toggle") {
          const on = opts[sp.key] === "on";
          return (
            <div key={sp.key} className="opt-toggle">
              <div><b>{sp.label}</b>{cur.hint && <small>{sp.choices.find((c) => c.v === "on")?.hint}</small>}</div>
              <button className="sw" aria-pressed={on} aria-label={sp.label} disabled={readOnly}
                onClick={() => { sfx.tap(); onChange?.({ ...opts, [sp.key]: on ? "off" : "on" }); }} />
            </div>
          );
        }
        return (
          <div key={sp.key} className="opt-block">
            <span className="lbl">{sp.label}<em>{cur.hint ? ` · ${cur.hint}` : ""}</em></span>
            <div className={"opt-row " + (sp.kind ?? "pill")}>
              {sp.choices.map((c) => {
                const on = c.v === cur.v;
                return (
                  <motion.button key={c.v} className={"opt-chip" + (on ? " on" : "")} aria-pressed={on} disabled={readOnly && !on}
                    whileTap={{ scale: 0.92 }} onClick={() => { if (readOnly) return; sfx.tap(); onChange?.({ ...opts, [sp.key]: c.v }); }}>
                    {c.swatch && (
                      <span className="sw-dots">{c.swatch.map((col, i) => <i key={i} style={{ background: col }} />)}</span>
                    )}
                    <span>{c.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
