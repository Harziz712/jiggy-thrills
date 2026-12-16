/** Small drawn cover for each game card on the home screen. */
export function Art({ id }: { id: string }) {
  const bg = <rect width="200" height="120" fill="#2f1850" />;
  switch (id) {
    case "four":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}<rect x="45" y="14" width="110" height="96" rx="12" fill="#5a33a0" />
          {Array.from({ length: 30 }, (_, i) => { const r = (i / 6) | 0, c = i % 6; const v = [[4, 1], [4, 2], [3, 2], [4, 3], [3, 3], [2, 3], [4, 4], [3, 4], [2, 4], [1, 4]].findIndex(([a, b]) => a === r && b === c);
            return <circle key={i} cx={60 + c * 16} cy={28 + r * 17} r={6.5} fill={v < 0 ? "#1a0c2e" : v % 2 ? "#3fd6c6" : "#ff7a1a"} />; })}
        </svg>
      );
    case "ludo":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          <g transform="translate(55 10)"><rect width="100" height="100" rx="8" fill="#fff3e2" />
            <rect width="40" height="40" fill="#ff3b5c" /><rect x="60" width="40" height="40" fill="#3fd67a" /><rect x="60" y="60" width="40" height="40" fill="#ffc93c" /><rect y="60" width="40" height="40" fill="#4aa3ff" />
            <path d="M40 40 L50 50 L40 60Z" fill="#ff3b5c" /><path d="M60 40 L50 50 L40 40Z" fill="#3fd67a" /><path d="M60 60 L50 50 L60 40Z" fill="#ffc93c" /><path d="M40 60 L50 50 L60 60Z" fill="#4aa3ff" />
            {[[12, 12], [28, 28], [72, 12], [88, 28], [72, 72], [88, 88], [12, 72], [28, 88]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={6} fill="#fff" stroke="#22103a" strokeWidth={2} />)}
          </g>
          <g transform="translate(150 62) rotate(18)"><rect width="30" height="30" rx="6" fill="#fff3e2" /><circle cx="8" cy="8" r="3" fill="#22103a" /><circle cx="15" cy="15" r="3" fill="#22103a" /><circle cx="22" cy="22" r="3" fill="#22103a" /></g>
        </svg>
      );
    case "cards":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          {[[-14, "#fff3e2", "circle"], [-4, "#fff3e2", "triangle"], [6, "#fff3e2", "star"], [16, "#c4161c", "J"]].map(([r, f, s], i) => (
            <g key={i} transform={`translate(${62 + i * 22} 22) rotate(${r as number} 25 40)`}>
              <rect width="50" height="76" rx="7" fill={f as string} stroke="#22103a" strokeWidth={2} />
              {s === "circle" && <circle cx="25" cy="38" r="12" fill="#c4161c" />}
              {s === "triangle" && <path d="M25 24 L38 50 H12Z" fill="#c4161c" />}
              {s === "star" && <path d="M25 24l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#c4161c" />}
              {s === "J" && <text x="25" y="48" textAnchor="middle" fontSize="24" fill="#fff" fontFamily="Lilita One, sans-serif">J!</text>}
            </g>
          ))}
        </svg>
      );
    case "trivia":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          <circle cx="100" cy="58" r="40" fill="#ffc93c" /><text x="100" y="78" textAnchor="middle" fontSize="56" fill="#2a1100" fontFamily="Lilita One, sans-serif">?</text>
          {[[30, 30, "#3fd6c6"], [170, 36, "#ff6fb5"], [40, 92, "#ff7a1a"], [162, 92, "#b07bff"]].map(([x, y, c], i) => <rect key={i} x={(x as number) - 18} y={(y as number) - 9} width="36" height="18" rx="9" fill={c as string} />)}
        </svg>
      );
    case "wahala":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}<ellipse cx="100" cy="110" rx="70" ry="7" fill="#1a0c2e" />
          <path d="M35 66 Q35 108 100 108 Q165 108 165 66Z" fill="#a8601e" /><ellipse cx="100" cy="66" rx="65" ry="12" fill="#c98636" /><ellipse cx="100" cy="67" rx="58" ry="8" fill="#3a1a06" />
          <circle cx="100" cy="38" r="22" fill="#ffc93c" stroke="#fff" strokeWidth="3" /><text x="100" y="46" textAnchor="middle" fontFamily="Lilita One, sans-serif" fontSize="20" fill="#2a1100">₦5</text>
          <circle cx="150" cy="26" r="12" fill="#ff3b5c" /><text x="150" y="31" textAnchor="middle" fontFamily="Lilita One, sans-serif" fontSize="12" fill="#fff">!!</text>
        </svg>
      );
    case "ayo":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}<rect x="18" y="26" width="164" height="68" rx="18" fill="#8a4a16" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <g key={i}><circle cx={38 + i * 25} cy={46} r={10} fill="#3a1a06" /><circle cx={38 + i * 25} cy={74} r={10} fill="#3a1a06" />
              <circle cx={35 + i * 25} cy={44} r={2.6} fill="#f2e6d0" /><circle cx={41 + i * 25} cy={48} r={2.6} fill="#f2e6d0" /><circle cx={38 + i * 25} cy={74} r={2.6} fill="#f2e6d0" /></g>
          ))}
        </svg>
      );
    case "draughts":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          {Array.from({ length: 36 }, (_, i) => { const r = (i / 6) | 0, c = i % 6; return <rect key={i} x={55 + c * 15} y={15 + r * 15} width="15" height="15" fill={(r + c) % 2 ? "#5a33a0" : "#fff3e2"} />; })}
          {[[1, 0], [3, 0], [5, 0], [0, 1], [2, 1]].map(([c, r], i) => <circle key={"a" + i} cx={62.5 + c * 15} cy={22.5 + r * 15} r="6" fill="#3fd6c6" />)}
          {[[0, 5], [2, 5], [4, 5], [3, 4], [5, 4]].map(([c, r], i) => <circle key={"b" + i} cx={62.5 + c * 15} cy={22.5 + r * 15} r="6" fill="#ff7a1a" />)}
        </svg>
      );
    case "dots":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}<rect x="62" y="22" width="36" height="36" fill="#ff7a1a" opacity=".5" /><rect x="98" y="58" width="36" height="36" fill="#3fd6c6" opacity=".5" />
          <path d="M62 22h72M62 22v36M98 22v72M62 58h72M134 58v36M98 94h36" stroke="#fff3e2" strokeWidth="4" strokeLinecap="round" />
          {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={62 + (i % 4) * 36} cy={22 + ((i / 4) | 0) * 36} r="5" fill="#ffc93c" />)}
        </svg>
      );
    case "pairs":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          {[0, 1, 2, 3].map((i) => <rect key={i} x={28 + i * 38} y={i % 2 ? 34 : 26} width="32" height="46" rx="6" fill={i === 1 || i === 2 ? "#ffc93c" : "#4a2a78"} stroke="#fff3e2" strokeWidth="2" transform={`rotate(${[-8, -3, 4, 9][i]} ${44 + i * 38} 52)`} />)}
          <text x="82" y="62" fontFamily="Lilita One, sans-serif" fontSize="11" fill="#2a1100">Suya</text><text x="120" y="60" fontFamily="Lilita One, sans-serif" fontSize="11" fill="#2a1100">Suya</text>
        </svg>
      );
    case "chess":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          {Array.from({ length: 16 }, (_, i) => { const r = (i / 4) | 0, c = i % 4; return <rect key={i} x={60 + c * 20} y={20 + r * 20} width="20" height="20" fill={(r + c) % 2 ? "#5a3418" : "#e8c890"} />; })}
          <path d="M88 96h24l-3-8h-18zM92 88l2-26h12l2 26zM90 62h20l-4-6h-12zM96 56c-6-4-4-14 4-14s10 10 4 14z" fill="#f4f7ff" stroke="#22103a" strokeWidth="2" />
          <path d="M126 96h22l-2-7h-18zM131 89c-4-14 2-24 14-30l4 4-2 6 6 6-4 6-8-2c-2 4-2 8 0 10z" fill="#6b4bd1" stroke="#22103a" strokeWidth="2" />
        </svg>
      );
    case "pool":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}<rect x="20" y="18" width="160" height="84" rx="10" fill="#4a220c" /><rect x="30" y="28" width="140" height="64" rx="4" fill="#0f6a45" />
          {[[30, 28], [100, 26], [170, 28], [30, 92], [100, 94], [170, 92]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" fill="#050308" />)}
          {[[120, 60, "#ffc93c"], [131, 54, "#1b5fa8"], [131, 66, "#e0262b"], [142, 48, "#111"], [142, 60, "#5a2a9a"], [142, 72, "#ff7a1a"]].map(([x, y, c], i) => <circle key={"b" + i} cx={x as number} cy={y as number} r="6" fill={c as string} stroke="#fff3" />)}
          <circle cx="66" cy="60" r="6" fill="#fff8ee" /><rect x="-10" y="58" width="68" height="4" rx="2" fill="#e0a24a" transform="rotate(-4 60 60)" />
        </svg>
      );
    case "words":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          {"JIGYWORD".split("").map((ch, i) => { const r = (i / 4) | 0, c = i % 4, on = [0, 1, 2, 6].includes(i); return (
            <g key={i} transform={`translate(${52 + c * 26} ${28 + r * 30})`}><rect width="22" height="22" rx="5" fill={on ? "#ffc93c" : "#f0d9a8"} stroke="#22103a" strokeWidth="2" /><text x="11" y="17" textAnchor="middle" fontSize="15" fontFamily="Lilita One, sans-serif" fill="#3a1f0c">{ch}</text></g>); })}
        </svg>
      );
    case "snakes":
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          {Array.from({ length: 25 }, (_, i) => { const r = (i / 5) | 0, c = i % 5; return <rect key={i} x={50 + c * 20} y={10 + r * 20} width="20" height="20" fill={(r + c) % 2 ? "#b9e3a0" : "#f6e7b8"} />; })}
          <path d="M70 100 L118 22" stroke="#c98636" strokeWidth="4" /><path d="M80 104 L128 26" stroke="#c98636" strokeWidth="4" />
          <path d="M140 24 C 100 40, 160 60, 120 76 S 80 96, 70 92" stroke="#3fd67a" strokeWidth="7" fill="none" strokeLinecap="round" /><circle cx="140" cy="24" r="7" fill="#3fd67a" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 200 120" aria-hidden="true">{bg}
          {Array.from({ length: 12 }, (_, i) => { const r = (i / 4) | 0, c = i % 4; return <circle key={i} cx={52 + c * 26} cy={30 + r * 28} r="10" fill={["#ff3b5c", "#ffc93c", "#4aa3ff", "#b07bff", "#ff7a1a", "#3fd67a"][(r * 2 + c * 3) % 6]} />; })}
          <circle cx="160" cy="26" r="4" fill="#ffc93c" /><circle cx="170" cy="26" r="4" fill="#fff" /><circle cx="160" cy="54" r="4" fill="#ffc93c" /><circle cx="170" cy="54" r="4" fill="#ffc93c" />
        </svg>
      );
  }
}
