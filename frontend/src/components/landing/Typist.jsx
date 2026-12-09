/** A person at a desk, typing on a laptop. Hands move while `typing`. Used on the intro and final slides. */
export default function Typist({ typing, link = false, className = '' }) {
  return (
    <div className={`lp-typist ${typing ? 'is-typing' : ''} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 360 290" role="presentation">
        {link && <path className="lp-typist__link" d="M328 92 L356 8" />}

        <line x1="12" y1="283" x2="348" y2="283" className="lp-typist__floor" />

        {/* chair */}
        <rect x="56" y="110" width="13" height="98" rx="6" className="ink" />
        <rect x="56" y="198" width="94" height="12" rx="4" className="ink" />
        <rect x="100" y="210" width="8" height="54" className="ink" />
        <rect x="72" y="262" width="64" height="6" rx="3" className="ink" />
        <circle cx="78" cy="275" r="5" className="line" />
        <circle cx="130" cy="275" r="5" className="line" />

        {/* desk */}
        <rect x="188" y="170" width="164" height="10" rx="2" className="ink" />
        <rect x="330" y="180" width="10" height="103" className="ink" />

        {/* far arm */}
        <g className="lp-typist__hand lp-typist__hand--far">
          <path d="M120 142 L148 176 L232 160" className="arm-far" />
          <circle cx="236" cy="159" r="6.5" className="skin" />
        </g>

        {/* legs */}
        <rect x="88" y="184" width="100" height="21" rx="10" className="ink" />
        <rect x="170" y="190" width="18" height="80" rx="8" className="ink" />
        <path d="M164 268 h32 a8 8 0 0 1 8 8 v4 h-40 z" className="shoe" />

        {/* body */}
        <path d="M84 200 C79 160 92 134 116 127 L133 129 C144 150 141 178 137 200 Z" className="hoodie" />

        {/* head */}
        <rect x="119" y="110" width="12" height="20" className="skin-flat" />
        <circle cx="129" cy="96" r="21" className="skin" />
        <path d="M107 99 C102 74 124 68 138 72 C150 76 154 86 151 93 C140 88 129 91 123 99 C119 105 117 111 112 113 Z" className="ink" />
        <circle cx="122" cy="100" r="4" className="skin" />
        <circle cx="142" cy="96" r="2" className="ink" />
        <path d="M141 106 q4 3 8 0" className="mouth" />

        {/* laptop */}
        <rect x="204" y="162" width="98" height="8" rx="2" className="device" />
        <polygon points="296,166 306,166 331,95 321,92" className="device" />
        <line x1="300" y1="161" x2="322" y2="98" className="glow" />

        {/* near arm */}
        <g className="lp-typist__hand">
          <path d="M124 140 L151 178 L218 164" className="arm-outline" />
          <path d="M124 140 L151 178 L218 164" className="arm" />
          <circle cx="222" cy="162" r="7" className="skin" />
        </g>
      </svg>
    </div>
  )
}
