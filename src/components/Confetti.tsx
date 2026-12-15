"use client";
import { useMemo } from "react";
import { motion } from "framer-motion";

const COLS = ["#ff7a1a", "#ffc93c", "#3fd6c6", "#ff6fb5", "#b07bff", "#fff3e2"];

export function Confetti({ n = 70 }: { n?: number }) {
  const bits = useMemo(() => Array.from({ length: n }, (_, i) => ({
    x: Math.random() * 100, d: 1.6 + Math.random() * 1.8, delay: Math.random() * 0.5, r: Math.random() * 720 - 360,
    w: 6 + Math.random() * 8, c: COLS[i % COLS.length], drift: Math.random() * 30 - 15,
  })), [n]);
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <motion.i key={i} style={{ left: b.x + "%", width: b.w, height: b.w * 0.45, background: b.c }}
          initial={{ y: "-10vh", rotate: 0, x: 0 }} animate={{ y: "110vh", rotate: b.r, x: b.drift + "vw" }}
          transition={{ duration: b.d, delay: b.delay, ease: "easeIn" }} />
      ))}
    </div>
  );
}
