import { useState } from "react";
import { Pause, Play } from "lucide-react";
import type { ChatThemeKey } from "@/lib/chat-themes";

// Original vector artwork. No downloaded assets, transport, or chat state.
function CityArtwork() {
  return (
    <svg
      viewBox="0 0 1000 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="city-sun" cx="740" cy="95" r="72" />
      <g className="city-skyline">
        <path d="M0 174V99h44v75h12V63h32v111h18V118h50v56h18V44h43v130h16V90h63v84h18V68h38v106h17V31h46v143h17V86h30v88h20V110h54v64h17V54h39v120h22V93h58v81h15V29h39v145h22V71h49v103h18V115h49v59h19V83h36v91h20V60h55v114h28V101h49v73h24V48h48v126h30v46H0Z" />
        <path
          className="city-windows"
          d="M65 78v65m122-82v85m157-94v105m253-110v99m257-76v81"
          strokeWidth="8"
          strokeDasharray="4 8"
        />
      </g>
      <path className="city-road" d="M0 179h1000v41H0Z" />
      <path className="city-road-line" d="M0 207h1000" strokeWidth="2" strokeDasharray="42 28" />
      <g className="city-palms">
        <path
          d="M847 185q-9-44-1-91m0 0q-20-24-49-6 22-1 42 10m7-4q18-27 44-13-27 2-38 17m-6-4q-5-31-27-27 16 9 21 28m6-1q25-4 38 17-24-11-33-11"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      <g className="city-helicopter">
        <path
          d="M515 55q-6-16-26-15h-20q-20 0-22 15h68l-2 8h-50l-14-6-31-4v-6l31 1m35-9v-8m-40 0h80m-60 36h46m-40-4v4m32-4v4"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path className="city-rotor" d="M444 31h80" strokeWidth="3" />
      </g>
      <g className="city-racer">
        <path className="city-car-body" d="M100 183l14-18h45l24 18 28 5v15H83v-13Z" />
        <path className="city-car-glass" d="m122 169-9 14h56l-16-14Z" />
        <path d="M84 190h17m94 1h16" stroke="currentColor" strokeWidth="4" />
        <circle cx="112" cy="202" r="10" />
        <circle cx="184" cy="202" r="10" />
        <circle className="city-wheel" cx="112" cy="202" r="5" />
        <circle className="city-wheel" cx="184" cy="202" r="5" />
      </g>
      <g className="city-drifter">
        <path
          className="city-drift-smoke"
          d="M628 193q-35-21-63 2m63 3q-43-4-67 17"
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <path className="city-car-body" d="m624 182 16-17h39l22 17 29 7v14H613v-15Z" />
        <path className="city-car-glass" d="m645 170-10 12h51l-13-12Z" />
        <circle cx="638" cy="202" r="10" />
        <circle cx="708" cy="202" r="10" />
        <circle className="city-wheel" cx="638" cy="202" r="5" />
        <circle className="city-wheel" cx="708" cy="202" r="5" />
      </g>
      <path className="city-neon" d="M0 176h1000" strokeWidth="2" />
    </svg>
  );
}

function HauntedArtwork() {
  return (
    <svg
      viewBox="0 0 1000 220"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="haunted-moon" cx="760" cy="60" r="43" />
      <path className="haunted-lightning" d="m735 0-24 34h19l-33 46 14-39h-18l23-41" />
      <g className="haunted-mansion">
        <path d="M602 194V91l33-35 34 35v44h18V77l43-47 45 47v58h20V91l32-35 34 35v103Z" />
        <path
          className="haunted-roofs"
          d="m593 93 42-48 43 48m-5-14 57-61 59 61m-2 14 40-48 42 48"
          fill="none"
          strokeWidth="6"
        />
        <path
          className="haunted-windows"
          d="M625 102h18v24h-18Zm95-20h19v28h-19Zm97 20h18v24h-18ZM625 147h18v22h-18Zm192 0h18v22h-18Z"
        />
        <path className="haunted-door" d="M712 194v-39a18 18 0 0 1 36 0v39" />
      </g>
      <g className="haunted-bats" fill="currentColor">
        <path d="M420 65q-23-26-39-11l16 2-2 15 22-1 4 7 4-7 22 1-2-15 16-2q-16-15-41 11Z" />
        <path d="M850 36q-16-20-30-9l13 2-2 11 16-1 3 6 3-6 16 1-2-11 13-2q-14-11-30 9Z" />
        <path d="M548 106q-13-18-25-8l10 2-1 10 13-1 3 5 3-5 13 1-1-10 10-2q-12-10-25 8Z" />
      </g>
      <g className="haunted-skull">
        <path d="M922 95c-44 0-48 66-22 75v22h44v-22c26-9 22-75-22-75Z" />
        <path className="haunted-skull-eyes" d="m898 127 17 6-3 17-14-5Zm48 0-17 6 3 17 14-5Z" />
        <path
          d="m922 150-7 14h14Zm-15 26v16m15-16v16m15-16v16"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        />
      </g>
      <g className="haunted-floating-eyes">
        <path d="m472 153 15 5-4 8-11-5Zm41 0-15 5 4 8 11-5Z" />
      </g>
      <g className="haunted-candles">
        <path d="M570 194v-26h8v26m-14 0h21m267 0v-26h8v26m-14 0h21" fill="none" strokeWidth="4" />
        <path
          className="haunted-flame"
          d="M574 151c-12 17-9 20 0 20s12-3 0-20Zm282 0c-12 17-9 20 0 20s12-3 0-20Z"
        />
      </g>
      <path className="haunted-ground" d="M0 195q210-25 440 0t560-6v31H0Z" />
      <g className="haunted-fog" fill="none" strokeWidth="18" strokeLinecap="round">
        <path d="M350 192q80-22 180 0t225 0 220 0" />
        <path d="M450 211q70-16 180 0t260 0" />
      </g>
    </svg>
  );
}

export function CinematicChatScene({ theme }: { theme: ChatThemeKey }) {
  const [paused, setPaused] = useState(false);
  if (theme !== "gta_city_nights" && theme !== "haunted_nights") return null;
  const city = theme === "gta_city_nights";
  return (
    <section
      className="cinematic-chat-scene"
      data-scene={city ? "city" : "haunted"}
      data-paused={paused}
      aria-label={city ? "City Nights scene" : "Haunted Nights scene"}
    >
      <div className="cinematic-chat-art" aria-hidden="true">
        {city ? <CityArtwork /> : <HauntedArtwork />}
      </div>
      <div className="cinematic-chat-caption">
        <span className="cinematic-chat-eyebrow">YAARZO / AFTER DARK</span>
        <h2>{city ? "City Nights" : "Haunted Nights"}</h2>
        <p>{city ? "Neon streets. Real connections." : "The night has a thousand stories."}</p>
      </div>
      <button
        type="button"
        className="cinematic-motion-toggle"
        aria-label={paused ? "Play scene animation" : "Pause scene animation"}
        aria-pressed={paused}
        onClick={() => setPaused((value) => !value)}
      >
        {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
      </button>
    </section>
  );
}
