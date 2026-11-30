import { useId } from "react";

export type ProofSpriteId =
  "tile" | "buddy" | "gauge" | "coin" | "bubble" | "bug";

export function ProofSprite({ id }: { id: ProofSpriteId }) {
  const uid = useId();
  const top = uid + "-top";
  const side = uid + "-side";
  const highlight = uid + "-highlight";
  const fill = (name: string) => "url(#" + name + ")";

  if (id === "buddy") {
    return (
      // A fixed-size raster of the original model, loaded after the hero paints.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="proof-sprite proof-sprite-buddy"
        src="/home/proof-buddy.webp"
        width={1080}
        height={945}
        alt=""
        aria-hidden="true"
        decoding="async"
        loading="lazy"
      />
    );
  }

  return (
    <svg
      className={"proof-sprite proof-sprite-" + id}
      viewBox="0 0 160 160"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={top} x2="80%" y2="100%">
          <stop stopColor="var(--white)" />
          <stop
            offset=".44"
            stopColor={
              id === "tile" ? "var(--studio-lime)" : "var(--studio-lavender)"
            }
          />
          <stop
            offset="1"
            stopColor={
              id === "tile" ? "var(--studio-lime)" : "var(--line-strong)"
            }
          />
        </linearGradient>
        <linearGradient id={side} x2="96%" y2="100%">
          <stop stopColor="var(--line-strong)" />
          <stop offset="1" stopColor="var(--studio-accent-dark)" />
        </linearGradient>
        <linearGradient id={highlight} x2="95%" y2="100%">
          <stop stopColor="var(--studio-accent)" />
          <stop offset="1" stopColor="var(--studio-night)" />
        </linearGradient>
      </defs>
      {id === "tile" && (
        <g transform="rotate(-8 77 76)">
          <rect
            x="31"
            y="31"
            width="103"
            height="101"
            rx="25"
            fill={fill(side)}
          />
          <rect
            x="21"
            y="22"
            width="103"
            height="101"
            rx="24"
            fill={fill(top)}
            stroke="var(--line-strong)"
          />
          <path
            d="M29 59V47Q29 30 47 30H89"
            fill="none"
            stroke="var(--white)"
            strokeOpacity=".8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="m47 73 18 18 34-38"
            fill="none"
            stroke="var(--white)"
            strokeWidth="15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="m46 70 18 18 34-38"
            fill="none"
            stroke={fill(highlight)}
            strokeWidth="13"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {id === "coin" && (
        <g transform="rotate(-25 78 78)">
          <ellipse cx="87" cy="88" rx="48" ry="55" fill={fill(side)} />
          <path
            d="M107 128l9-8m-1-1 9-8m-3-4 8-8m-5-6 8-7"
            fill="none"
            stroke="var(--studio-lavender)"
            strokeOpacity=".57"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <ellipse
            cx="75"
            cy="77"
            rx="48"
            ry="55"
            fill={fill(top)}
            stroke="var(--line-strong)"
          />
          <ellipse
            cx="75"
            cy="76"
            rx="36"
            ry="42"
            fill="none"
            stroke="var(--white)"
            strokeWidth="2.8"
          />
          <path
            d="m59 57 17-9 16 9v18l-16 9-17-9Zm0 0 17 9 16-9m-16 9v18m-17-1v9l17 9 16-9v-9"
            fill="none"
            stroke={fill(highlight)}
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {id === "bubble" && (
        <g>
          <path
            d="M41 36h86q17 0 17 19v43q0 19-17 19H86l-20 20q-5 4-10-2v-18H41q-18 0-18-19V55q0-19 18-19Z"
            fill={fill(side)}
          />
          <path
            d="M30 28h86q18 0 18 19v43q0 19-18 19H76l-22 20q-6 4-9-3v-17H30Q12 109 12 90V47q0-19 18-19Z"
            fill={fill(top)}
            stroke="var(--line-strong)"
          />
          <path
            d="M20 58V48q0-12 12-12h67"
            fill="none"
            stroke="var(--white)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <g fill={fill(highlight)}>
            <circle cx="45" cy="70" r="7" />
            <circle cx="73" cy="70" r="7" />
            <circle cx="101" cy="70" r="7" />
          </g>
        </g>
      )}
      {id === "gauge" && (
        <g>
          <path
            d="M28 107a55 55 0 0 1 110 0v12q0 12-12 12H40q-12 0-12-12Z"
            fill={fill(side)}
          />
          <path
            d="M19 100a55 55 0 0 1 110 0v11q0 12-12 12H31q-12 0-12-12Z"
            fill={fill(top)}
            stroke="var(--line-strong)"
          />
          <path
            d="M30 95a45 45 0 0 1 89 0"
            fill="none"
            stroke="var(--white)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M36 104a39 39 0 0 1 19-34"
            fill="none"
            stroke="var(--studio-accent)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M63 67a37 37 0 0 1 24 0"
            fill="none"
            stroke="var(--line-strong)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M95 71a39 39 0 0 1 18 33"
            fill="none"
            stroke="var(--studio-lime)"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="m76 101 23-25"
            stroke={fill(highlight)}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="75" cy="102" r="8" fill={fill(highlight)} />
        </g>
      )}
      {id === "bug" && (
        <g transform="rotate(10 80 80)">
          <path
            d="m45 65-18-9M43 85H20m25 18-17 11m86-46 19-9m-17 27 23 1m-24 17 18 12"
            fill="none"
            stroke={fill(side)}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <ellipse cx="85" cy="88" rx="39" ry="46" fill={fill(side)} />
          <ellipse
            cx="77"
            cy="83"
            rx="38"
            ry="45"
            fill={fill(top)}
            stroke="var(--line-strong)"
          />
          <path d="M50 62q2-19 26-22 21 0 29 22Z" fill={fill(highlight)} />
          <path
            d="m62 48-4-15m32 15 5-15"
            fill="none"
            stroke={fill(highlight)}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M77 68v43"
            stroke="var(--line-strong)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="62" cy="82" r="5" fill="var(--studio-accent)" />
          <circle cx="92" cy="82" r="5" fill="var(--studio-accent)" />
          <circle cx="65" cy="101" r="4" fill="var(--studio-accent)" />
          <circle cx="89" cy="101" r="4" fill="var(--studio-accent)" />
        </g>
      )}
    </svg>
  );
}
