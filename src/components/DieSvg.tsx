interface DieSvgProps {
  readonly value: number | null;
  readonly sides: number;
  readonly held: boolean;
}

const D6_PIPS: Readonly<Record<number, readonly [number, number][]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

export function DieSvg({ value, sides, held }: DieSvgProps) {
  const fill = held ? 'var(--die-held-bg)' : 'var(--die-fill)';
  const stroke = held ? 'var(--die-held-ring)' : 'var(--die-stroke)';
  const strokeWidth = held ? 5 : 3.5;

  if (sides === 6) {
    const pips = value !== null ? (D6_PIPS[value] ?? []) : [];
    return (
      <svg viewBox="0 0 100 100" className="die-svg" aria-hidden="true">
        <rect
          x="6"
          y="6"
          width="88"
          height="88"
          rx="18"
          ry="18"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
        {value === null ? (
          <text
            x="50"
            y="58"
            textAnchor="middle"
            fontSize="32"
            fontWeight="700"
            fill="var(--text-muted)"
          >
            ?
          </text>
        ) : (
          pips.map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="8.5" fill="var(--die-pip)" />
          ))
        )}
      </svg>
    );
  }

  if (sides === 4) {
    return (
      <svg viewBox="0 0 100 100" className="die-svg" aria-hidden="true">
        <polygon
          points="50,8 93,86 7,86"
          strokeLinejoin="round"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
        <text
          x="50"
          y="72"
          textAnchor="middle"
          fontSize="36"
          fontWeight="800"
          fill="var(--die-pip)"
        >
          {value ?? '?'}
        </text>
      </svg>
    );
  }

  if (sides === 8) {
    return (
      <svg viewBox="0 0 100 100" className="die-svg" aria-hidden="true">
        <polygon
          points="50,6 92,50 50,94 8,50"
          strokeLinejoin="round"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
        <polygon
          points="50,18 78,50 50,82 22,50"
          fill="none"
          stroke={stroke}
          strokeOpacity="0.22"
          strokeWidth="2"
        />
        <text
          x="50"
          y="61"
          textAnchor="middle"
          fontSize="36"
          fontWeight="800"
          fill="var(--die-pip)"
        >
          {value ?? '?'}
        </text>
      </svg>
    );
  }

  // d10 (or other non-d6 polygon)
  return (
    <svg viewBox="0 0 100 100" className="die-svg" aria-hidden="true">
      <polygon
        points="50,5 91,36 78,86 50,95 22,86 9,36"
        strokeLinejoin="round"
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      <polyline
        points="9,36 50,52 91,36"
        fill="none"
        stroke={stroke}
        strokeOpacity="0.22"
        strokeWidth="2"
      />
      <text
        x="50"
        y="62"
        textAnchor="middle"
        fontSize="34"
        fontWeight="800"
        fill="var(--die-pip)"
      >
        {value ?? '?'}
      </text>
    </svg>
  );
}
