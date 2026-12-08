/**
 * A barber's guide chart: a head in profile with the three zones of a cut (top, sides, back and
 * neckline) shaded in brass and numbered, so the notes beside it read like a chart on the shop wall.
 */
export function CutDiagram({ zones, className = "" }: { zones: { top: boolean; sides: boolean; back: boolean }; className?: string }) {
  return (
    <svg viewBox="0 0 300 330" role="img" aria-label="Head in profile showing the top, sides and neckline of the cut" className={className}>
      <defs>
        <pattern id="cut-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#565449" strokeWidth="1.4" />
        </pattern>
      </defs>
      {/* neck and shoulders */}
      <path d="M104 238 C108 262 106 286 92 312 L210 312 C196 290 190 268 192 246" fill="#ece6d9" stroke="#11120d" strokeWidth="1.5" />
      {/* head: back of the skull on the left, the face on the right */}
      <path
        d="M150 42 C92 42 56 84 56 146 C56 196 76 230 104 244 C122 254 152 262 178 262 C192 262 200 254 202 242 L204 226 C214 226 222 222 222 214 L220 204 C228 202 230 196 226 190 L222 182 C232 180 238 174 234 166 L224 148 C224 92 202 42 150 42 Z"
        fill="#fffbf4"
        stroke="#11120d"
        strokeWidth="1.5"
      />
      {/* zone 1: top */}
      <path d="M62 128 C64 74 102 40 150 40 C196 40 222 76 226 120 C196 104 160 98 128 102 C100 106 78 114 62 128 Z" fill={zones.top ? "#d8cfbc" : "#ece6d9"} stroke="#11120d" strokeWidth="1.2" />
      {/* zone 2: sides, above and around the ear */}
      <path d="M62 128 C78 114 100 106 128 102 C140 101 150 102 158 104 L156 170 C136 166 112 168 92 180 C76 170 64 152 62 128 Z" fill={zones.sides ? "url(#cut-hatch)" : "transparent"} stroke="#11120d" strokeWidth="1" strokeDasharray="3 3" />
      {/* zone 3: back and neckline */}
      <path d="M62 150 C66 190 82 222 106 240 L112 214 C94 202 80 184 72 160 Z" fill={zones.back ? "#d8cfbc" : "transparent"} fillOpacity="0.55" stroke="#11120d" strokeWidth="1" />
      {/* ear */}
      <path d="M128 150 C116 150 112 164 116 178 C120 192 132 196 140 188 C146 180 144 152 128 150 Z" fill="#fffbf4" stroke="#11120d" strokeWidth="1.3" />
      {/* eye and brow */}
      <path d="M196 156 C202 152 210 152 214 156" fill="none" stroke="#11120d" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M194 142 C202 136 212 136 218 140" fill="none" stroke="#11120d" strokeWidth="1.6" strokeLinecap="round" />
      {/* numbered markers */}
      {[
        { n: 1, x: 150, y: 70 },
        { n: 2, x: 98, y: 138 },
        { n: 3, x: 80, y: 196 },
      ].map((m) => (
        <g key={m.n}>
          <circle cx={m.x} cy={m.y} r="12" fill="#11120d" />
          <text x={m.x} y={m.y + 4.5} textAnchor="middle" fontSize="13" fontWeight="600" fill="#fffbf4" fontFamily="var(--font-mono), monospace">{m.n}</text>
        </g>
      ))}
    </svg>
  );
}
