"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { clone, shuffle, SEAT_COLORS, type BoardProps, type GameDef } from "@/lib/types";

// first option is the correct one; options are shuffled when a game starts
const BANK: [string, string, string, string, string][] = [
  ["What is the capital of Nigeria?", "Abuja", "Lagos", "Kano", "Ibadan"],
  ["In what year did Nigeria gain independence?", "1960", "1963", "1957", "1966"],
  ["Nigeria became a republic in which year?", "1963", "1960", "1970", "1979"],
  ["What is the smaller unit of the naira?", "Kobo", "Pesewa", "Cent", "Shilling"],
  ["The rivers Niger and Benue meet at which town?", "Lokoja", "Onitsha", "Makurdi", "Jebba"],
  ["How many states does Nigeria have?", "36", "30", "37", "32"],
  ["Which musician pioneered Afrobeat?", "Fela Anikulapo-Kuti", "King Sunny Ade", "Ebenezer Obey", "Osita Osadebe"],
  ["Who wrote 'Things Fall Apart'?", "Chinua Achebe", "Wole Soyinka", "Cyprian Ekwensi", "Ben Okri"],
  ["Who was the first Nigerian to win a Nobel Prize?", "Wole Soyinka", "Chinua Achebe", "Ken Saro-Wiwa", "Chimamanda Adichie"],
  ["Olumo Rock is in which city?", "Abeokuta", "Ibadan", "Oyo", "Akure"],
  ["Yankari Game Reserve is in which state?", "Bauchi", "Kaduna", "Plateau", "Kwara"],
  ["Suya is spiced with which pepper mix?", "Yaji", "Ogiri", "Iru", "Uda"],
  ["Which city is known as the Coal City?", "Enugu", "Jos", "Aba", "Owerri"],
  ["Which city is known as the Garden City?", "Port Harcourt", "Calabar", "Benin City", "Uyo"],
  ["Third Mainland Bridge is in which city?", "Lagos", "Abuja", "Port Harcourt", "Warri"],
  ["What is the highest point in Nigeria?", "Chappal Waddi", "Zuma Rock", "Obudu Plateau", "Shere Hills"],
  ["The Osun-Osogbo Sacred Grove is in which state?", "Osun", "Oyo", "Ekiti", "Ondo"],
  ["The Calabar Carnival takes place in which state?", "Cross River", "Akwa Ibom", "Rivers", "Bayelsa"],
  ["What colours are on the Nigerian flag?", "Green and white", "Green, white and red", "Green and yellow", "Green, black and white"],
  ["Who designed the Nigerian flag?", "Taiwo Akinkunmi", "Herbert Macaulay", "Obafemi Awolowo", "Ahmadu Bello"],
  ["Abuja officially replaced Lagos as capital in which year?", "1991", "1976", "1985", "1999"],
  ["Nigeria's coast lies on which gulf?", "Gulf of Guinea", "Gulf of Aden", "Gulf of Sidra", "Persian Gulf"],
  ["Which of these countries does NOT border Nigeria?", "Ghana", "Benin", "Chad", "Cameroon"],
  ["The Nigerian Civil War ended in which year?", "1970", "1967", "1975", "1966"],
  ["Ofada rice is usually eaten with which sauce?", "Ayamase", "Egusi", "Ogbono", "Banga"],
  ["Egusi soup is made with what?", "Melon seeds", "Groundnuts", "Okra", "Palm fruit"],
  ["Akara is made from what?", "Beans", "Yam", "Plantain", "Cassava"],
  ["Eba is made from what?", "Garri", "Yam flour", "Plantain flour", "Semolina"],
  ["Kainji Dam is on which river?", "Niger", "Benue", "Ogun", "Kaduna"],
  ["Which is Nigeria's most populous city?", "Lagos", "Kano", "Ibadan", "Abuja"],
  ["Who was Nigeria's first Prime Minister?", "Abubakar Tafawa Balewa", "Nnamdi Azikiwe", "Obafemi Awolowo", "Ahmadu Bello"],
  ["Who was Nigeria's first President?", "Nnamdi Azikiwe", "Olusegun Obasanjo", "Shehu Shagari", "Yakubu Gowon"],
  ["Nigeria hosted FESTAC, the arts festival, in which year?", "1977", "1985", "1966", "1990"],
  ["Nigeria won Olympic football gold at which Games?", "Atlanta 1996", "Sydney 2000", "Barcelona 1992", "Beijing 2008"],
  ["The Super Eagles won their first Africa Cup of Nations in?", "1980", "1994", "2013", "1976"],
  ["Which Chimamanda Adichie novel is set during the Biafran war?", "Half of a Yellow Sun", "Americanah", "Purple Hibiscus", "Dream Count"],
  ["Nigeria and which country famously argue over who makes the best jollof?", "Ghana", "Senegal", "Cameroon", "Kenya"],
  ["Zuma Rock is in which state?", "Niger", "Kogi", "Nasarawa", "Kaduna"],
  ["The Sukur Cultural Landscape, a UNESCO site, is in which state?", "Adamawa", "Borno", "Taraba", "Gombe"],
  ["The Durbar festival with horse riders is famous in which city?", "Kano", "Enugu", "Lagos", "Calabar"],
  ["Nollywood's 'Living in Bondage' was released in which year?", "1992", "1985", "1999", "2004"],
  ["Burna Boy's 'Twice as Tall' won a Grammy in which year?", "2021", "2019", "2023", "2017"],
  ["'Agbada' is what kind of clothing?", "A wide flowing robe", "A head wrap", "A beaded necklace", "A wrapper skirt"],
  ["Which of these is the largest ethnic group in northern Nigeria?", "Hausa", "Ijaw", "Tiv", "Efik"],
  ["What is Nigeria's national bird?", "Black crowned crane", "Eagle", "Hornbill", "Grey parrot"],
];
const QS = 10, TIME = 15000;
interface S { order: number[]; opts: string[][]; i: number; phase: "q" | "reveal" | "done"; qStart: number; ans: (number | null)[]; ms: number[]; sc: number[]; n: number; msg: string }
type M = { a: "ans"; k: number } | { a: "timeup" } | { a: "next" };

export const Trivia: GameDef<S, M> = {
  id: "trivia", name: "Naija Trivia", tag: "Everyone answers the same question at once. Fast and right wins.", min: 2, max: 4, accent: "#ffc93c",
  rules: [`${QS} questions about Nigeria: culture, food, places, history, music and sport.`, "Everyone answers at the same time. You have 15 seconds.", "A right answer scores 100, plus up to 100 more for speed.", "Highest score after the last question wins."],
  init(players) {
    const order = shuffle(BANK.map((_, i) => i)).slice(0, QS);
    return { order, opts: order.map((q) => shuffle(BANK[q].slice(1))), i: 0, phase: "q", qStart: Date.now() + 600, ans: players.map(() => null), ms: players.map(() => 0), sc: players.map(() => 0), n: players.length, msg: "" };
  },
  actors: (s) => (s.phase === "q" ? s.ans.map((a, i) => (a === null ? i : -1)).filter((i) => i >= 0) : []),
  apply(s, m, by) {
    const n = clone(s);
    if (m.a === "ans") {
      if (s.phase !== "q" || s.ans[by] !== null || m.k < 0 || m.k > 3) return null;
      const took = Math.max(0, Date.now() - s.qStart);
      n.ans[by] = m.k; n.ms[by] = took;
      if (n.opts[s.i][m.k] === BANK[s.order[s.i]][1]) n.sc[by] += 100 + Math.round(Math.max(0, TIME - took) / 150);
      if (n.ans.every((a) => a !== null)) n.phase = "reveal";
      return n;
    }
    if (m.a === "timeup") { if (s.phase !== "q") return null; n.phase = "reveal"; return n; }
    if (s.phase !== "reveal") return null;
    if (s.i + 1 >= QS) { n.phase = "done"; return n; }
    n.i++; n.phase = "q"; n.qStart = Date.now() + 400; n.ans = n.ans.map(() => null); return n;
  },
  auto(s) {
    if (s.phase === "q") return { m: { a: "timeup" }, delay: s.qStart + TIME - Date.now() };
    if (s.phase === "reveal") return { m: { a: "next" }, delay: 2600 };
    return null;
  },
  bot(s, by, diff) {
    const right = s.opts[s.i].indexOf(BANK[s.order[s.i]][1]);
    const p = { chill: 0.45, sharp: 0.7, ruthless: 0.9 }[diff];
    if (Math.random() < p) return { a: "ans", k: right };
    const wrong = [0, 1, 2, 3].filter((k) => k !== right);
    return { a: "ans", k: wrong[Math.floor(Math.random() * 3)] };
  },
  botDelay: () => 2000 + Math.random() * 7000,
  outcome(s) {
    if (s.phase !== "done") return null;
    const m = Math.max(...s.sc), w = s.sc.map((v, i) => (v === m ? i : -1)).filter((i) => i >= 0);
    return { winners: w.length > 1 ? [] : w };
  },
  score: (s, i) => String(s.sc[i]),
  Board: TriviaBoard,
};

function TriviaBoard({ state: s, players, mine, act }: BoardProps<S, M>) {
  const [now, setNow] = useState(Date.now());
  const [localStart, setLocalStart] = useState(Date.now());
  useEffect(() => { setLocalStart(Date.now()); }, [s.i]);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(id); }, []);
  const left = Math.max(0, TIME - (now - localStart));
  const right = BANK[s.order[s.i]][1];
  // who is answering on this device: in pass & play, the first local player who hasn't answered
  const who = mine.find((p) => s.ans[p] === null && !players[p]?.bot);
  return (
    <div className="trivia">
      <div className="tbar"><motion.i animate={{ width: s.phase === "q" ? `${(left / TIME) * 100}%` : "0%" }} transition={{ ease: "linear", duration: 0.2 }} /></div>
      <p className="qn">Question {s.i + 1} of {QS}</p>
      <AnimatePresence mode="wait">
        <motion.h3 key={s.i} className="qq" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}>{BANK[s.order[s.i]][0]}</motion.h3>
      </AnimatePresence>
      {mine.length > 1 && s.phase === "q" && who !== undefined && <p className="hint">{players[who].name}, your answer:</p>}
      <div className="opts">
        {s.opts[s.i].map((o, k) => {
          const reveal = s.phase !== "q";
          const pickedBy = s.ans.map((a, p) => (a === k && (reveal || mine.includes(p)) ? p : -1)).filter((p) => p >= 0);
          return (
            <motion.button key={s.i + "-" + k} className={"opt" + (reveal && o === right ? " right" : "") + (reveal && o !== right && pickedBy.length ? " wrong" : "")}
              disabled={s.phase !== "q" || who === undefined} onClick={() => who !== undefined && act({ a: "ans", k }, who)}
              initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: k * 0.06 }}>
              {o}
              <span className="who">{pickedBy.map((p) => <i key={p} style={{ background: SEAT_COLORS[p] }}>{players[p].name[0]}</i>)}</span>
            </motion.button>
          );
        })}
      </div>
      <p className="hint">{s.phase === "q" ? `${Math.ceil(left / 1000)}s · ${s.ans.filter((a) => a !== null).length}/${s.n} answered` : `Answer: ${right}`}</p>
    </div>
  );
}
