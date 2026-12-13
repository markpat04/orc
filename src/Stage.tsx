import { useId } from "react";
import type { SectionId } from "./score";
import "./stage.css";

interface StageProps {
  playing: boolean;
  beat: number;
  dynamics: number;
  activeSections: Record<SectionId, boolean>;
  soundingSections?: Record<SectionId, boolean>;
  selectedSection: SectionId | null;
  onSelect: (id: SectionId) => void;
  layout: "american" | "german";
}

const SECTIONS: {
  id: SectionId;
  name: string;
  short: string;
  color: string;
  players: number;
}[] = [
  { id: "violin", name: "Violins", short: "V I", color: "#eab597", players: 8 },
  { id: "viola", name: "Violas", short: "V A", color: "#d9c68c", players: 6 },
  { id: "cello", name: "Cellos", short: "V C", color: "#a9c8b8", players: 6 },
  {
    id: "bass",
    name: "Double basses",
    short: "C B",
    color: "#b7bec9",
    players: 4,
  },
];

function MusicStand({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} className="orc-music-stand">
      <path
        d="M0 -14V9m-8 3 8-3 8 3"
        fill="none"
        stroke="#596c68"
        strokeWidth="1.5"
      />
      <path
        d="m-12-27 24 0 2 15-28 0Z"
        fill="#203532"
        stroke="#7c8980"
        strokeWidth=".8"
      />
      <path
        d="M-10-25H-1V-14H-11Zm11 0H10L11-14H1Z"
        fill="#d8d5bc"
        opacity=".83"
      />
      <path
        d="M-8-22h5m-5 3h5m7-3h5m-5 3h5"
        stroke="#737e6c"
        strokeWidth=".7"
      />
    </g>
  );
}

function Musician({
  x,
  y,
  section,
  color,
  phase,
  moving,
  index,
}: {
  x: number;
  y: number;
  section: SectionId;
  color: string;
  phase: number;
  moving: boolean;
  index: number;
}) {
  const upright = section === "cello" || section === "bass";
  const bass = section === "bass";
  const bowAngle = moving
    ? Math.sin((phase + 0.25) * Math.PI + index * 0.2) * 13
    : -8;
  return (
    <g transform={`translate(${x} ${y})`} className="orc-musician">
      <ellipse cx="0" cy="19" rx="19" ry="5" fill="#071b19" opacity=".38" />
      <path
        d="M-8 7-12 23m18-16 7 16"
        stroke="#0c2321"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M-13 0h24v10h-24Z" fill="#263b37" />
      <path
        d="M-11-12Q0-20 10-12L13 6Q0 12-13 6Z"
        fill="#152b28"
        stroke="#4c625a"
        strokeWidth="1"
      />
      <path d="m-3-12 3 12 4-12" fill="#c9c9b4" opacity=".8" />
      <path d="m0-11 2 5-2 7-2-7Z" fill="#253a35" />
      <rect x="-3" y="-23" width="6" height="9" rx="2" fill="#b9a28a" />
      <ellipse cx="0" cy="-28" rx="7" ry="8" fill="#c5ad93" />
      <path
        d="M-7-28q-2-12 10-9 5 1 4 9l-5-5-9 4"
        fill={index % 3 === 0 ? "#8c8c7d" : "#28332d"}
      />
      {upright ? (
        <g
          transform={`translate(3 ${bass ? -3 : 2}) scale(${bass ? 1.12 : 0.9})`}
        >
          <path d="M0 25v15M-1-31v-13" stroke={color} strokeWidth="2" />
          <path
            d="M-2-26h4l2 10c9 1 10 9 5 13-4 4 6 7 5 16-1 14-25 14-26 0-1-9 9-12 5-16-5-4-4-12 5-13Z"
            fill={color}
            stroke="#665b45"
            strokeWidth="1.3"
          />
          <path d="M0-28V25" stroke="#5b4d39" strokeWidth="2" />
          <path d="m-7 9 2-5m11 5-2-5" stroke="#65533d" strokeWidth="1.2" />
          <path
            d="M-6-15q-9 3-13 12"
            fill="none"
            stroke="#50625a"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <g className="orc-bow-motion" transform={`rotate(${bowAngle} 0 3)`}>
            <path
              d="M-21 1 24 7"
              stroke="#e9d9b3"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d="M11-10 22 5 12 7"
              fill="none"
              stroke="#50625a"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
        </g>
      ) : (
        <g>
          <path
            d="m-2-16 24-9"
            stroke="#765e40"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M-7-20c-7-3-10 2-6 6 2 3-6 4-3 9 4 7 17 1 16-5-1-3-6-1-5-5 3-4 2-6-2-5"
            fill={color}
            stroke="#826649"
            strokeWidth="1"
          />
          <path d="m-10-14 28-10" stroke="#6d553b" strokeWidth="1" />
          <path
            d="M-9-9-18-7-17-17m24 2 10-7"
            fill="none"
            stroke="#50625a"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <circle cx="18" cy="-23" r="2.5" fill="#c5ad93" />
          <g
            className="orc-bow-motion"
            transform={`rotate(${bowAngle} -6 -11)`}
          >
            <path
              d="m-18-28 21 33"
              stroke="#ecdfbe"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d="M-10-7 0 0 3 2"
              fill="none"
              stroke="#587066"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </g>
        </g>
      )}
    </g>
  );
}

export default function Stage({
  playing,
  beat,
  dynamics,
  activeSections,
  soundingSections,
  selectedSection,
  onSelect,
  layout,
}: StageProps) {
  const uid = useId().replaceAll(":", "");
  const strength = Number.isFinite(dynamics)
    ? Math.max(0, Math.min(1, dynamics))
    : 0.5;
  const phase = Number.isFinite(beat) ? beat : 0;
  const positions: Record<SectionId, { x: number; y: number; rotate: number }> =
    {
      violin: { x: 218, y: 290, rotate: -10 },
      viola: {
        x: layout === "american" ? 405 : 632,
        y: layout === "american" ? 210 : 298,
        rotate: layout === "american" ? -3 : 12,
      },
      cello: {
        x: layout === "american" ? 632 : 405,
        y: layout === "american" ? 298 : 230,
        rotate: layout === "american" ? 12 : -3,
      },
      bass: { x: 738, y: 194, rotate: 8 },
    };
  return (
    <div className="orc-stage" data-playing={playing}>
      <svg
        viewBox="0 0 900 480"
        role="group"
        aria-label="Interactive orchestra seating. Select a section to adjust its sound."
        className="orc-stage-svg"
      >
        <defs>
          <radialGradient id={`${uid}-floor`} cx="50%" cy="35%" r="65%">
            <stop offset="0" stopColor="#29453e" />
            <stop offset="1" stopColor="#142b27" />
          </radialGradient>
          <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7c9787" stopOpacity=".3" />
            <stop offset="1" stopColor="#7c9787" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={`${uid}-light`}>
            <stop offset="0" stopColor="#dcc896" stopOpacity=".1" />
            <stop offset="1" stopColor="#dcc896" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g aria-hidden="true">
          <path
            d="M85 88Q450-23 815 88"
            stroke="#8ca28b"
            strokeWidth="1"
            opacity=".16"
            fill="none"
          />
          <path
            d="M112 103Q450 3 788 103"
            stroke="#8ca28b"
            strokeWidth="1"
            opacity=".08"
            fill="none"
          />
          {Array.from({ length: 23 }, (_, i) => (
            <path
              key={i}
              d={`M${107 + i * 31} 52v42`}
              stroke="#79917c"
              opacity={i % 3 ? ".045" : ".12"}
            />
          ))}
          <ellipse
            cx="450"
            cy="240"
            rx="415"
            ry="210"
            fill={`url(#${uid}-light)`}
          />
          <ellipse cx="450" cy="300" rx="409" ry="142" fill="#0c201e" />
          <path d="M41 274v25a409 142 0 0 0 818 0v-25" fill="#102622" />
          <ellipse
            cx="450"
            cy="274"
            rx="409"
            ry="142"
            fill={`url(#${uid}-floor)`}
            stroke={`url(#${uid}-rim)`}
            strokeWidth="1.5"
          />
          {[115, 146, 180].map((radius) => (
            <path
              key={radius}
              d={`M${450 - radius * 2} ${252 - radius * 0.3} Q450 ${360 + radius * 0.4} ${450 + radius * 2} ${252 - radius * 0.3}`}
              fill="none"
              stroke="#789485"
              strokeWidth=".8"
              opacity=".1"
            />
          ))}
          <path
            d="M450 161V386M142 262l210 90m406-90-210 90"
            stroke="#86a08e"
            strokeWidth=".6"
            opacity=".08"
          />
        </g>

        <text x="48" y="41" className="orc-stage-kicker">
          THE ENSEMBLE
        </text>
        <g transform="translate(740 35)" aria-hidden="true">
          <circle cx="0" cy="0" r="3" fill={playing ? "#b9dbb8" : "#647a6e"} />
          <text x="12" y="4" className="orc-stage-status">
            {playing ? "PERFORMING" : "AT REST"}
          </text>
        </g>

        {SECTIONS.map(({ id, name, short, color, players }) => {
          const { x, y, rotate } = positions[id];
          const active = activeSections[id];
          const selected = selectedSection === id;
          const moving = playing && active && (soundingSections?.[id] ?? true);
          return (
            <g
              key={id}
              className={`orc-section${selected ? " is-selected" : ""}${!active ? " is-muted" : ""}`}
              transform={`translate(${x} ${y})`}
              role="button"
              tabIndex={0}
              aria-label={`Select ${name}${active ? "" : ", muted"}`}
              aria-pressed={selected}
              onClick={() => onSelect(id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(id);
                }
              }}
            >
              <title>
                {name} · {players} players · {active ? "active" : "muted"}
              </title>
              <ellipse
                className="orc-section-target"
                cx="0"
                cy="-12"
                rx={id === "bass" ? 83 : 105}
                ry="68"
                fill="transparent"
              />
              <ellipse
                className="orc-section-halo"
                cx="0"
                cy="5"
                rx={id === "bass" ? 77 : 101}
                ry="41"
                fill={color}
                opacity={
                  selected ? 0.14 : moving ? 0.025 + strength * 0.045 : 0.025
                }
              />
              <ellipse
                className="orc-section-focus"
                cx="0"
                cy="0"
                rx={id === "bass" ? 82 : 108}
                ry="66"
                fill="none"
                stroke={color}
                strokeWidth="1.5"
                strokeDasharray="3 5"
              />
              <g
                transform={`rotate(${rotate})`}
                className="orc-players"
                opacity={active ? 1 : 0.38}
              >
                {Array.from({ length: players }, (_, i) => {
                  const row = Math.floor(i / 2);
                  const xx =
                    (i % 2 === 0 ? -29 : 28) + row * (id === "violin" ? -5 : 4);
                  const yy = -47 + row * 25;
                  return (
                    <g key={i}>
                      <Musician
                        x={xx}
                        y={yy}
                        section={id}
                        color={color}
                        phase={phase}
                        moving={moving}
                        index={i}
                      />
                      {i % 2 === 0 && <MusicStand x={xx + 28} y={yy + 15} />}
                    </g>
                  );
                })}
              </g>
              <g
                transform={`translate(0 ${id === "bass" ? 47 : 72})`}
                className="orc-section-label"
              >
                <text
                  y="0"
                  textAnchor="middle"
                  fill={color}
                  className="orc-section-name"
                >
                  {name}
                </text>
                <text y="17" textAnchor="middle" className="orc-section-meta">
                  {short} <tspan dx="5">·</tspan>
                  <tspan dx="5">{players} PLAYERS</tspan>
                </text>
              </g>
            </g>
          );
        })}

        <g aria-hidden="true" transform="translate(450 370)">
          <ellipse cx="0" cy="19" rx="48" ry="15" fill="#0a1d1b" opacity=".7" />
          <path
            d="m-29-4 29-9 29 9v13l-29 10-29-10Z"
            fill="#233b34"
            stroke="#6e8372"
            strokeWidth=".8"
          />
          <path
            d="m-29-4 29 9 29-9M0 5v14"
            fill="none"
            stroke="#78917c"
            opacity=".4"
          />
          <path
            d="M-8 0v-17m16 17v-17"
            stroke="#9baf91"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="m-11-19 11-4 11 4v-20l-11-4-11 4Z" fill="#d7d7bb" />
          <path
            d="M0-43v24m-8-17 5-1m6 0 5 1m-16 3 5-1m6 0 5 1"
            stroke="#596c58"
            strokeWidth=".8"
          />
          <text x="0" y="50" textAnchor="middle" className="orc-stage-you">
            YOUR PODIUM
          </text>
        </g>
        <text x="48" y="457" className="orc-stage-footnote">
          {layout === "american" ? "AMERICAN" : "GERMAN-INSPIRED"} SEATING
        </text>
        <text x="852" y="457" textAnchor="end" className="orc-stage-footnote">
          SELECT A SECTION TO SHAPE ITS SOUND
        </text>
      </svg>
    </div>
  );
}
