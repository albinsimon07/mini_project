import { useId } from 'react'

// Code on the monitor: each line is a few coloured segments [x offset, width, kind].
const CODE = [
  [[0, 30, 'kw'], [34, 46, 'id']],
  [[0, 22, 'kw'], [26, 38, 'id'], [68, 14, 'plain']],
  [[8, 26, 'kw'], [38, 52, 'id']],
  [[0, 28, 'kw'], [32, 40, 'str']],
  [[8, 18, 'kw'], [30, 30, 'id'], [64, 22, 'fn']],
  [[0, 34, 'kw'], [38, 26, 'id']],
  [[0, 24, 'kw'], [28, 12, 'num']],
]

// Keywords that pop off the keyboard and float into the screen.
const SPARKS = [
  ['SELECT', 34],
  ['JOIN', -6],
  ['WHERE', 56],
  ['*', 14],
  ['GROUP BY', 44],
  ['ORDER BY', 4],
]

/**
 * A developer at a desk, seen from behind so the monitor is visible. While `typing`, the code
 * on screen writes itself, keywords float up from the keyboard, the hands tap and the head
 * nods along to the headphones. Used on the intro and final slides.
 */
export default function Typist({ typing, link = false, className = '' }) {
  const halo = `halo-${useId().replace(/:/g, '')}`

  return (
    <div className={`lp-typist ${typing ? 'is-typing' : ''} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 400 300" role="presentation">
        <defs>
          <radialGradient id={halo}>
            <stop offset="0" stopColor="#ffd84a" stopOpacity="0.6" />
            <stop offset="1" stopColor="#ffd84a" stopOpacity="0" />
          </radialGradient>
        </defs>

        {link && <path className="lp-typist__link" d="M356 58 L398 4" />}

        {/* light from the screen */}
        <ellipse className="lp-tp__halo" cx="276" cy="118" rx="124" ry="96" fill={`url(#${halo})`} />
        <line x1="8" y1="291" x2="392" y2="291" className="lp-typist__floor" />

        {/* desk */}
        <rect x="26" y="198" width="366" height="10" rx="2" className="ink" />
        <rect x="40" y="208" width="10" height="83" className="ink" />
        <rect x="368" y="208" width="10" height="83" className="ink" />

        {/* plant */}
        <g className="lp-tp__plant">
          <path d="M47 180 C36 168 33 154 40 146 C49 155 51 168 47 180 Z" className="leaf" />
          <path d="M47 180 C58 170 63 158 58 148 C49 157 45 169 47 180 Z" className="leaf" />
          <path d="M47 180 C44 164 45 150 50 138 C55 152 52 168 47 180 Z" className="leaf" />
        </g>
        <rect x="36" y="178" width="22" height="20" rx="3" className="pot" />

        {/* monitor */}
        <rect x="269" y="176" width="14" height="22" className="ink" />
        <rect x="244" y="193" width="64" height="6" rx="3" className="ink" />
        <rect x="192" y="56" width="168" height="124" rx="9" className="ink" />
        <rect x="200" y="64" width="152" height="104" rx="4" className="screen" />
        <circle cx="208" cy="71" r="2" className="dim" />
        <circle cx="215" cy="71" r="2" className="dim" />
        <circle cx="222" cy="71" r="2" className="dim" />
        {CODE.map((segs, l) => (
          <g key={l}>
            <rect x="206" y={80 + l * 11} width="4" height="4" rx="1" className="dim" />
            <g className="lp-tp__code" style={{ '--l': l }}>
              {segs.map(([x, w, kind]) => (
                <rect key={x} x={216 + x} y={79 + l * 11} width={w} height="5.5" rx="2" className={`c-${kind}`} />
              ))}
            </g>
          </g>
        ))}
        <rect x="216" y="156" width="6" height="8" className="lp-tp__cursor" />

        {/* coffee */}
        <path className="lp-tp__steam" d="M328 170 q-5 -7 0 -14 q5 -7 0 -14" />
        <path className="lp-tp__steam lp-tp__steam--b" d="M337 170 q-5 -7 0 -14 q5 -7 0 -14" />
        <rect x="322" y="176" width="20" height="22" rx="3" className="cup" />
        <path d="M342 181 q9 0 9 7 q0 7 -9 7" className="line" />

        {/* keyboard */}
        <rect x="198" y="191" width="64" height="7" rx="2" className="cup" />

        {/* chair shadow, then the person behind the chair back */}
        <ellipse cx="129" cy="290" rx="52" ry="4" className="shadow" />
        <path d="M84 196 C80 150 96 118 128 114 C160 118 178 150 174 196 Z" className="hoodie" />
        <path d="M106 122 C112 104 146 104 152 122 C140 132 118 132 106 122 Z" className="hood" />

        <rect x="82" y="150" width="94" height="86" rx="16" className="ink" />
        <rect x="96" y="164" width="66" height="4" rx="2" className="dim" />
        <rect x="124" y="236" width="10" height="34" className="ink" />
        <rect x="92" y="268" width="74" height="6" rx="3" className="ink" />
        <circle cx="98" cy="281" r="5" className="line" />
        <circle cx="160" cy="281" r="5" className="line" />

        {/* arms reaching to the keyboard */}
        <g className="lp-tp__hand lp-tp__hand--far">
          <path d="M150 136 C176 156 206 176 238 189" className="arm-outline" />
          <path d="M150 136 C176 156 206 176 238 189" className="arm arm--far" />
          <circle cx="240" cy="189" r="5.5" className="skin" />
        </g>
        <g className="lp-tp__hand">
          <path d="M166 132 C184 146 196 168 214 187" className="arm-outline" />
          <path d="M166 132 C184 146 196 168 214 187" className="arm" />
          <circle cx="216" cy="189" r="6" className="skin" />
        </g>

        {/* head with headphones, nodding along */}
        <g className="lp-tp__head">
          <circle cx="129" cy="84" r="24" className="ink" />
          <path d="M118 62 q6 -9 15 -4 q-2 7 -9 8 z" className="ink" />
          <path d="M104 86 C104 50 154 50 154 86" className="band-outline" />
          <path d="M104 86 C104 50 154 50 154 86" className="band" />
          <rect x="96" y="76" width="14" height="24" rx="6" className="cup" />
          <rect x="148" y="76" width="14" height="24" rx="6" className="cup" />
          <rect x="152" y="82" width="6" height="12" rx="3" className="mark" />
        </g>
        <text x="168" y="70" className="lp-tp__note">
          ♪
        </text>
        <text x="176" y="60" className="lp-tp__note lp-tp__note--b">
          ♫
        </text>

        {/* keywords flying from the keyboard into the screen */}
        <g transform="translate(228 184)">
          {SPARKS.map(([word, dx], k) => {
            const w = word.length * 5.2 + 10
            return (
              <g key={word} className="lp-tp__spark" style={{ '--k': k, '--dx': `${dx}px` }}>
                <rect x={-w / 2} y="-7" width={w} height="13" rx="3" className="spark-box" />
                <text x="0" y="2.6" className="spark-text">
                  {word}
                </text>
              </g>
            )
          })}
        </g>
      </svg>
    </div>
  )
}
