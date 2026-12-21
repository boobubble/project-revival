/**
 * Yaarzo Poetry Background Gallery — 25 premium poetry wallpapers.
 *
 * Every background is drawn in code (SVG data URIs + CSS gradients). No image
 * files, no AI-generated artwork and no Storage buckets are used, so the
 * gallery adds no network requests and no binary assets to the repository.
 *
 * Category counts are fixed by the feature spec:
 * Love 4, Life 3, Friendship 3, Motivation 3, Sadness 3, Nature 3,
 * Social 2, Spiritual 3, General 1 — 25 in total.
 */

export type PoetryBackgroundCategory =
  | "Love"
  | "Life"
  | "Friendship"
  | "Motivation"
  | "Sadness"
  | "Nature"
  | "Social"
  | "Spiritual"
  | "General";

export type PoetryBackground = {
  /** Stable identifier stored with a poem once the schema supports it. */
  id: string;
  name: string;
  category: PoetryBackgroundCategory;
  /** CSS `background-image` value: a single inline SVG scene. */
  image: string;
  /** Fallback colour painted behind the scene. */
  color: string;
  /** Drives how strong the readability overlay has to be. */
  brightness: "dark" | "mid" | "bright";
};

export const POETRY_CATEGORIES: PoetryBackgroundCategory[] = [
  "Love",
  "Life",
  "Friendship",
  "Motivation",
  "Sadness",
  "Nature",
  "Social",
  "Spiritual",
  "General",
];

/* ------------------------------------------------------------------ */
/* SVG scene helpers                                                   */
/* ------------------------------------------------------------------ */

const encode = (svg: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, " ").trim())}")`;

const scene = (defs: string, body: string, w = 800, h = 800) =>
  encode(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`,
  );

type Stop = [offset: number, color: string, opacity?: number];

const stops = (list: Stop[]) =>
  list
    .map(
      ([offset, color, opacity]) =>
        `<stop offset="${offset}%" stop-color="${color}"${
          opacity === undefined ? "" : ` stop-opacity="${opacity}"`
        }/>`,
    )
    .join("");

const lg = (id: string, list: Stop[], x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;

const rg = (id: string, list: Stop[], cx = 0.5, cy = 0.5, r = 0.5) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`;

const soft = (id: string, std: number) =>
  `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${std}"/></filter>`;

/** Deterministic pseudo-random generator so every scene renders identically. */
const rand = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

const starField = (seed: number, count: number, w = 800, h = 460) => {
  const r = rand(seed);
  let out = "";
  for (let i = 0; i < count; i += 1) {
    out += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(
      0.6 +
      r() * 1.7
    ).toFixed(2)}" fill="#fff" opacity="${(0.3 + r() * 0.65).toFixed(2)}"/>`;
  }
  return out;
};

const bokeh = (seed: number, count: number, colors: string[], w = 800, h = 800) => {
  const r = rand(seed);
  let out = "";
  for (let i = 0; i < count; i += 1) {
    const color = colors[Math.floor(r() * colors.length)] ?? colors[0];
    out += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(
      8 +
      r() * 42
    ).toFixed(1)}" fill="${color}" opacity="${(0.08 + r() * 0.22).toFixed(2)}"/>`;
  }
  return out;
};

const rainStreaks = (seed: number, count: number, w = 800, h = 800) => {
  const r = rand(seed);
  let out = "";
  for (let i = 0; i < count; i += 1) {
    const x = r() * w;
    const y = r() * h;
    const len = 26 + r() * 70;
    out += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x - len * 0.22).toFixed(
      1,
    )}" y2="${(y + len).toFixed(1)}" stroke="#dbe6ff" stroke-width="${(0.8 + r() * 1.1).toFixed(
      2,
    )}" opacity="${(0.12 + r() * 0.3).toFixed(2)}"/>`;
  }
  return out;
};

const particles = (seed: number, count: number, w = 800, h = 800) => {
  const r = rand(seed);
  let out = "";
  for (let i = 0; i < count; i += 1) {
    out += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(
      1 +
      r() * 3.4
    ).toFixed(2)}" fill="#fff" opacity="${(0.06 + r() * 0.2).toFixed(2)}"/>`;
  }
  return out;
};

/** Simple standing person silhouette, anchored at the feet. */
const figure = (x: number, y: number, s: number, color = "#0a0713", opacity = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="${color}" opacity="${opacity}"><circle cx="0" cy="-30" r="8"/><path d="M-10 -21 q10 -7 20 0 l4 21 -9 0 -2 20 -6 0 -2 -20 -9 0 z"/></g>`;

const petal = (x: number, y: number, r: number, rot: number, color: string, opacity: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.55}" fill="${color}" opacity="${opacity}" transform="rotate(${rot} ${x} ${y})"/>`;

/* ------------------------------------------------------------------ */
/* The 25 backgrounds                                                  */
/* ------------------------------------------------------------------ */

export const POETRY_BACKGROUNDS: PoetryBackground[] = [
  /* ---- Love (4) ---- */
  {
    id: "love-rose-bokeh",
    name: "Romantic pink flowers with soft bokeh",
    category: "Love",
    brightness: "mid",
    color: "#2b0a1c",
    image: scene(
      rg("a", [
        [0, "#8d2a56", 0.95],
        [55, "#4b1230", 0.85],
        [100, "#1a0613", 0],
      ]) + soft("s", 14),
      `<rect width="800" height="800" fill="#2b0a1c"/><rect width="800" height="800" fill="url(#a)"/><g filter="url(#s)">${bokeh(
        11,
        26,
        ["#ff9ecb", "#ffd1e6", "#c9417f"],
      )}</g><g opacity="0.5">${petal(150, 620, 46, -18, "#ffb3d6", 0.5)}${petal(
        640,
        210,
        38,
        30,
        "#ff86bd",
        0.45,
      )}${petal(420, 720, 54, 12, "#ffd1e6", 0.35)}</g>`,
    ),
  },
  {
    id: "love-purple-sunset",
    name: "Purple sunset with a romantic silhouette",
    category: "Love",
    brightness: "mid",
    color: "#1c0b2b",
    image: scene(
      lg("s", [
        [0, "#170a2b"],
        [38, "#4a1a63"],
        [62, "#93307a"],
        [78, "#d95b7a"],
        [100, "#ffb27a"],
      ]) +
        rg(
          "g",
          [
            [0, "#ffd7a8", 0.9],
            [100, "#ffd7a8", 0],
          ],
          0.5,
          0.74,
          0.24,
        ),
      `<rect width="800" height="800" fill="url(#s)"/><circle cx="400" cy="592" r="62" fill="#ffe3bd" opacity="0.9"/><rect width="800" height="800" fill="url(#g)"/><path d="M0 640 q180 -70 340 -18 t460 -34 v212 H0 z" fill="#160821"/><path d="M0 706 q240 -48 420 -6 t380 -22 v122 H0 z" fill="#0c0413"/>`,
    ),
  },
  {
    id: "love-rose-petals",
    name: "Dreamy rose petals",
    category: "Love",
    brightness: "bright",
    color: "#3a1024",
    image: scene(
      rg("a", [
        [0, "#c2517f", 0.85],
        [60, "#5e1b38", 0.9],
        [100, "#25081a", 0],
      ]) + soft("s", 10),
      `<rect width="800" height="800" fill="#3a1024"/><rect width="800" height="800" fill="url(#a)"/><g filter="url(#s)">${
        petal(180, 220, 60, -24, "#ffc0dc", 0.55) +
        petal(520, 160, 44, 40, "#ff9ec9", 0.5) +
        petal(660, 460, 66, 8, "#ffd9ea", 0.42) +
        petal(300, 520, 52, -46, "#ff86b8", 0.45) +
        petal(120, 660, 40, 22, "#ffc0dc", 0.4) +
        petal(560, 700, 58, -12, "#ffd9ea", 0.36)
      }</g>`,
    ),
  },
  {
    id: "love-moonlit-romance",
    name: "Moonlit romantic scenery",
    category: "Love",
    brightness: "dark",
    color: "#0a0d24",
    image: scene(
      lg("s", [
        [0, "#070a1f"],
        [46, "#16214d"],
        [78, "#3a2f6b"],
        [100, "#6b4a86"],
      ]) +
        rg(
          "m",
          [
            [0, "#fff6e0", 0.95],
            [22, "#ffe9c0", 0.5],
            [100, "#ffe9c0", 0],
          ],
          0.72,
          0.24,
          0.3,
        ) +
        soft("s", 6),
      `<rect width="800" height="800" fill="url(#s)"/><g opacity="0.7">${starField(3, 90)}</g><circle cx="576" cy="192" r="46" fill="#fff5df"/><rect width="800" height="800" fill="url(#m)"/><path d="M0 610 q200 -80 400 -22 t400 -40 v252 H0 z" fill="#0a0a1c"/><g filter="url(#s)"><ellipse cx="400" cy="640" rx="150" ry="14" fill="#ffe9c0" opacity="0.18"/></g>${figure(
        340,
        612,
        1.5,
        "#05040d",
      )}${figure(372, 612, 1.45, "#05040d")}`,
    ),
  },

  /* ---- Life (3) ---- */
  {
    id: "life-moonlit-lake",
    name: "Moonlit lake and starry sky",
    category: "Life",
    brightness: "dark",
    color: "#050a18",
    image: scene(
      lg("s", [
        [0, "#03060f"],
        [42, "#0a1630"],
        [70, "#132a4d"],
        [100, "#1b3a5c"],
      ]) +
        rg(
          "m",
          [
            [0, "#eaf2ff", 0.95],
            [18, "#cfe0ff", 0.45],
            [100, "#cfe0ff", 0],
          ],
          0.3,
          0.2,
          0.26,
        ),
      `<rect width="800" height="800" fill="url(#s)"/><g opacity="0.8">${starField(
        7,
        130,
        800,
        420,
      )}</g><circle cx="240" cy="164" r="38" fill="#f2f7ff"/><rect width="800" height="800" fill="url(#m)"/><rect y="470" width="800" height="330" fill="#071225"/><g opacity="0.5">${[
        492, 520, 552, 590, 636, 690,
      ]
        .map(
          (y, i) =>
            `<rect x="${180 - i * 12}" y="${y}" width="${130 + i * 26}" height="${
              5 + i
            }" rx="3" fill="#cfe0ff" opacity="${0.3 - i * 0.03}"/>`,
        )
        .join("")}</g><path d="M0 470 h800 v18 q-400 26 -800 4 z" fill="#040a16"/>`,
    ),
  },
  {
    id: "life-quiet-road",
    name: "Quiet road under a dramatic night sky",
    category: "Life",
    brightness: "dark",
    color: "#06080f",
    image: scene(
      lg("s", [
        [0, "#05070e"],
        [36, "#0e1830"],
        [62, "#20304f"],
        [100, "#3c4a63"],
      ]) +
        rg(
          "h",
          [
            [0, "#8fa6c8", 0.55],
            [100, "#8fa6c8", 0],
          ],
          0.5,
          0.56,
          0.4,
        ) +
        soft("s", 5),
      `<rect width="800" height="800" fill="url(#s)"/><g opacity="0.6">${starField(
        13,
        80,
        800,
        380,
      )}</g><rect width="800" height="800" fill="url(#h)"/><path d="M0 470 h800 v330 H0 z" fill="#080b13"/><path d="M330 470 h140 l160 330 H170 z" fill="#12161f"/><g opacity="0.75">${[
        [398, 486, 5, 12],
        [396, 520, 7, 18],
        [393, 570, 9, 26],
        [389, 640, 12, 38],
        [384, 730, 15, 52],
      ]
        .map(
          ([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d9c48a"/>`,
        )
        .join(
          "",
        )}</g><g filter="url(#s)"><ellipse cx="400" cy="470" rx="120" ry="16" fill="#a9c0e6" opacity="0.25"/></g>`,
    ),
  },
  {
    id: "life-twilight-landscape",
    name: "Peaceful twilight landscape",
    category: "Life",
    brightness: "mid",
    color: "#120b22",
    image: scene(
      lg("s", [
        [0, "#130b26"],
        [34, "#2d1a45"],
        [58, "#6b2f56"],
        [76, "#b8574f"],
        [100, "#e9a06a"],
      ]) +
        rg(
          "g",
          [
            [0, "#ffcf9a", 0.75],
            [100, "#ffcf9a", 0],
          ],
          0.5,
          0.7,
          0.3,
        ),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#g)"/><path d="M0 560 q160 -60 300 -12 t500 -30 v282 H0 z" fill="#1b1024" opacity="0.92"/><path d="M0 650 q220 -54 380 -8 t420 -26 v184 H0 z" fill="#100817"/><g opacity="0.5">${[
        120, 210, 640, 710,
      ]
        .map((x) => `<rect x="${x}" y="500" width="3" height="70" fill="#0d0714"/>`)
        .join("")}</g>`,
    ),
  },

  /* ---- Friendship (3) ---- */
  {
    id: "friends-sunset",
    name: "Friends watching a sunset",
    category: "Friendship",
    brightness: "mid",
    color: "#2a0f14",
    image: scene(
      lg("s", [
        [0, "#2a0f14"],
        [30, "#6b1f2a"],
        [56, "#b8452f"],
        [76, "#e8873c"],
        [100, "#ffd08a"],
      ]) +
        rg(
          "g",
          [
            [0, "#fff0c4", 0.95],
            [30, "#ffcf7a", 0.5],
            [100, "#ffcf7a", 0],
          ],
          0.5,
          0.66,
          0.28,
        ),
      `<rect width="800" height="800" fill="url(#s)"/><circle cx="400" cy="530" r="58" fill="#fff3d0" opacity="0.92"/><rect width="800" height="800" fill="url(#g)"/><path d="M0 596 q200 -46 400 -6 t400 -28 v238 H0 z" fill="#160709"/><g>${figure(
        300,
        596,
        1.6,
        "#0a0305",
      )}${figure(352, 596, 1.7, "#0a0305")}${figure(404, 596, 1.55, "#0a0305")}${figure(
        456,
        596,
        1.68,
        "#0a0305",
      )}</g>`,
    ),
  },
  {
    id: "friends-silhouettes",
    name: "Silhouettes of friends together",
    category: "Friendship",
    brightness: "mid",
    color: "#160a2c",
    image: scene(
      lg("s", [
        [0, "#100726"],
        [40, "#2c1350"],
        [70, "#5b2a78"],
        [100, "#a4559b"],
      ]) +
        rg(
          "g",
          [
            [0, "#ffd9f0", 0.6],
            [100, "#ffd9f0", 0],
          ],
          0.5,
          0.34,
          0.44,
        ) +
        soft("s", 8),
      `<rect width="800" height="800" fill="url(#s)"/><g opacity="0.6">${starField(
        21,
        70,
        800,
        340,
      )}</g><rect width="800" height="800" fill="url(#g)"/><path d="M0 620 h800 v180 H0 z" fill="#0d0519"/><g filter="url(#s)" opacity="0.5"><ellipse cx="400" cy="612" rx="260" ry="26" fill="#e6a7d8"/></g>${figure(
        240,
        620,
        1.75,
        "#07020f",
      )}${figure(300, 620, 1.9, "#07020f")}${figure(362, 620, 1.8, "#07020f")}${figure(
        424,
        620,
        1.95,
        "#07020f",
      )}${figure(492, 620, 1.7, "#07020f")}`,
    ),
  },
  {
    id: "friends-bonfire",
    name: "Warm memories around a bonfire",
    category: "Friendship",
    brightness: "dark",
    color: "#100608",
    image: scene(
      rg(
        "f",
        [
          [0, "#ffd8a0", 0.95],
          [26, "#ff8a3c", 0.7],
          [60, "#8c2f14", 0.4],
          [100, "#8c2f14", 0],
        ],
        0.5,
        0.62,
        0.5,
      ) +
        lg("s", [
          [0, "#0b0407"],
          [100, "#170a0c"],
        ]) +
        soft("s", 12),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#f)"/><g filter="url(#s)">${bokeh(
        31,
        14,
        ["#ffb066", "#ff7a2f"],
      )}</g><path d="M400 470 q40 -60 8 -108 q46 26 40 96 q34 -34 22 -84 q40 60 6 122 q-40 34 -76 -26 z" fill="#ffb861" opacity="0.9"/><path d="M400 500 q22 -40 2 -72 q30 16 26 62 q22 -22 14 -54 q28 42 4 78 q-24 22 -46 -14 z" fill="#fff0c8" opacity="0.85"/><ellipse cx="400" cy="556" rx="120" ry="16" fill="#ff8a3c" opacity="0.35"/><g>${figure(
        180,
        560,
        1.9,
        "#070203",
      )}${figure(250, 566, 1.75, "#070203")}${figure(556, 566, 1.8, "#070203")}${figure(
        628,
        560,
        1.9,
        "#070203",
      )}</g>`,
    ),
  },

  /* ---- Motivation (3) ---- */
  {
    id: "motivation-golden-sunrise",
    name: "Golden sunrise over mountains",
    category: "Motivation",
    brightness: "bright",
    color: "#241105",
    image: scene(
      lg("s", [
        [0, "#2a1206"],
        [28, "#7a3208"],
        [52, "#c96f14"],
        [74, "#f2b544"],
        [100, "#ffe9a8"],
      ]) +
        rg(
          "g",
          [
            [0, "#fff6d8", 0.95],
            [26, "#ffd473", 0.55],
            [100, "#ffd473", 0],
          ],
          0.5,
          0.6,
          0.34,
        ),
      `<rect width="800" height="800" fill="url(#s)"/><circle cx="400" cy="478" r="66" fill="#fff8e2" opacity="0.92"/><rect width="800" height="800" fill="url(#g)"/><path d="M0 520 L140 400 L260 500 L400 360 L540 500 L660 420 L800 520 V800 H0 z" fill="#4a2207" opacity="0.9"/><path d="M0 620 L160 500 L300 610 L440 480 L600 620 L720 540 L800 630 V800 H0 z" fill="#2a1104"/>`,
    ),
  },
  {
    id: "motivation-mountain-peak",
    name: "Person standing on a mountain peak",
    category: "Motivation",
    brightness: "mid",
    color: "#08111f",
    image: scene(
      lg("s", [
        [0, "#060d1a"],
        [36, "#123055"],
        [64, "#2f6091"],
        [100, "#8fc0dc"],
      ]) +
        rg(
          "g",
          [
            [0, "#e8f6ff", 0.7],
            [100, "#e8f6ff", 0],
          ],
          0.62,
          0.42,
          0.4,
        ) +
        soft("s", 6),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#g)"/><path d="M0 560 L180 380 L320 520 L480 300 L640 500 L740 420 L800 500 V800 H0 z" fill="#0b1a2c"/><path d="M480 300 L540 372 L480 372 z" fill="#dcecf7" opacity="0.75"/><g filter="url(#s)" opacity="0.5"><ellipse cx="400" cy="560" rx="320" ry="30" fill="#cfe4f2"/></g>${figure(
        480,
        302,
        1.15,
        "#050a12",
      )}`,
    ),
  },
  {
    id: "motivation-road-to-light",
    name: "Dramatic road leading towards sunlight",
    category: "Motivation",
    brightness: "mid",
    color: "#0b0a12",
    image: scene(
      rg(
        "g",
        [
          [0, "#fff3cf", 0.98],
          [18, "#ffcf7a", 0.7],
          [46, "#a35a24", 0.4],
          [100, "#150d18", 0],
        ],
        0.5,
        0.5,
        0.5,
      ) +
        lg("s", [
          [0, "#0b0a12"],
          [100, "#171021"],
        ]) +
        soft("s", 10),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#g)"/><path d="M340 400 h120 l220 400 H120 z" fill="#14121b"/><g opacity="0.8">${[
        [396, 420, 4, 10],
        [394, 452, 6, 16],
        [391, 500, 8, 24],
        [387, 566, 11, 36],
        [382, 652, 14, 50],
        [376, 750, 17, 62],
      ]
        .map(
          ([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffe4a8"/>`,
        )
        .join(
          "",
        )}</g><g filter="url(#s)" opacity="0.6"><ellipse cx="400" cy="400" rx="180" ry="26" fill="#ffd88a"/></g>`,
    ),
  },

  /* ---- Sadness (3) ---- */
  {
    id: "sadness-rainy-window",
    name: "Rainy window with blurred lights",
    category: "Sadness",
    brightness: "mid",
    color: "#0d1420",
    image: scene(
      lg("s", [
        [0, "#0b111c"],
        [55, "#152238"],
        [100, "#24344f"],
      ]) +
        soft("s", 22) +
        soft("t", 3),
      `<rect width="800" height="800" fill="url(#s)"/><g filter="url(#s)">${bokeh(41, 16, [
        "#ffd9a0",
        "#8fd0ff",
        "#ff9ecb",
      ])}</g><g filter="url(#t)">${rainStreaks(43, 90)}</g><rect width="800" height="800" fill="#0b111c" opacity="0.28"/>`,
    ),
  },
  {
    id: "sadness-lonely-silhouette",
    name: "Lonely silhouette under a dark sky",
    category: "Sadness",
    brightness: "dark",
    color: "#06080e",
    image: scene(
      lg("s", [
        [0, "#04060b"],
        [60, "#0a1020"],
        [100, "#141c30"],
      ]) +
        rg(
          "r",
          [
            [0, "#7fa4d8", 0.4],
            [100, "#7fa4d8", 0],
          ],
          0.72,
          0.36,
          0.42,
        ) +
        soft("s", 8),
      `<rect width="800" height="800" fill="url(#s)"/><g opacity="0.35">${starField(
        51,
        40,
        800,
        300,
      )}</g><rect width="800" height="800" fill="url(#r)"/><path d="M0 640 h800 v160 H0 z" fill="#04060a"/><g filter="url(#s)" opacity="0.4"><ellipse cx="560" cy="640" rx="180" ry="18" fill="#8fb4e8"/></g>${figure(
        300,
        640,
        2.1,
        "#020306",
      )}`,
    ),
  },
  {
    id: "sadness-rain-street",
    name: "Rain-soaked empty street",
    category: "Sadness",
    brightness: "dark",
    color: "#080a12",
    image: scene(
      lg("s", [
        [0, "#070911"],
        [46, "#101827"],
        [100, "#1c2739"],
      ]) +
        soft("s", 16) +
        soft("t", 2),
      `<rect width="800" height="800" fill="url(#s)"/><rect y="470" width="800" height="330" fill="#0a0e18"/><g filter="url(#s)">${[
        150, 330, 520, 680,
      ]
        .map(
          (x, i) =>
            `<ellipse cx="${x}" cy="470" rx="46" ry="34" fill="${
              ["#ffd9a0", "#9fd8ff", "#ffc0dc", "#ffe6a8"][i]
            }" opacity="0.5"/><rect x="${x - 6}" y="470" width="12" height="240" fill="${
              ["#ffd9a0", "#9fd8ff", "#ffc0dc", "#ffe6a8"][i]
            }" opacity="0.14"/>`,
        )
        .join(
          "",
        )}</g><g filter="url(#t)">${rainStreaks(53, 70)}</g><rect width="800" height="800" fill="#070911" opacity="0.3"/>`,
    ),
  },

  /* ---- Nature (3) ---- */
  {
    id: "nature-misty-mountains",
    name: "Misty green mountains",
    category: "Nature",
    brightness: "mid",
    color: "#08150f",
    image: scene(
      lg("s", [
        [0, "#0a1a13"],
        [42, "#143026"],
        [72, "#2c5540"],
        [100, "#79a982"],
      ]) + soft("m", 18),
      `<rect width="800" height="800" fill="url(#s)"/><path d="M0 420 L150 300 L300 410 L450 280 L620 420 L740 340 L800 420 V800 H0 z" fill="#12291f"/><g filter="url(#m)" opacity="0.55"><rect y="380" width="800" height="90" fill="#cfe6d8"/></g><path d="M0 540 L170 430 L330 540 L500 420 L670 550 L780 480 L800 560 V800 H0 z" fill="#0c1d16"/><g filter="url(#m)" opacity="0.45"><rect y="520" width="800" height="80" fill="#dff0e4"/></g><path d="M0 660 L200 570 L380 670 L560 560 L740 680 L800 630 V800 H0 z" fill="#07130e"/>`,
    ),
  },
  {
    id: "nature-forest-light",
    name: "Forest with morning light",
    category: "Nature",
    brightness: "mid",
    color: "#07160f",
    image: scene(
      lg("s", [
        [0, "#0a1c12"],
        [48, "#12301f"],
        [100, "#3d6b45"],
      ]) +
        rg(
          "g",
          [
            [0, "#eaffd0", 0.6],
            [100, "#eaffd0", 0],
          ],
          0.62,
          0.16,
          0.5,
        ) +
        soft("s", 10),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#g)"/><g opacity="0.85">${[
        90, 210, 330, 470, 600, 720,
      ]
        .map(
          (x, i) =>
            `<rect x="${x}" y="${120 + i * 14}" width="${18 + i * 3}" height="700" fill="#061108" opacity="${
              0.75 - i * 0.05
            }"/>`,
        )
        .join(
          "",
        )}</g><g opacity="0.28" filter="url(#s)"><polygon points="480,0 560,0 300,800 180,800" fill="#f2ffdc"/><polygon points="640,0 700,0 520,800 440,800" fill="#f2ffdc"/></g><g filter="url(#s)" opacity="0.4"><rect y="700" width="800" height="100" fill="#9fd8a8"/></g>`,
    ),
  },
  {
    id: "nature-ocean-sky",
    name: "Ocean under a dramatic sky",
    category: "Nature",
    brightness: "mid",
    color: "#061321",
    image: scene(
      lg("s", [
        [0, "#050d1a"],
        [34, "#123055"],
        [58, "#2f6a8f"],
        [70, "#7fb8c9"],
        [100, "#d9ecdf"],
      ]) +
        lg("w", [
          [0, "#0d2c47"],
          [50, "#14405e"],
          [100, "#0a1f33"],
        ]),
      `<rect width="800" height="800" fill="url(#s)"/><rect y="520" width="800" height="280" fill="url(#w)"/><g opacity="0.45">${[
        548, 580, 616, 656, 702, 752,
      ]
        .map(
          (y, i) =>
            `<rect x="${60 + i * 30}" y="${y}" width="${680 - i * 60}" height="${3 + i}" rx="2" fill="#cfeaf2" opacity="${
              0.4 - i * 0.04
            }"/>`,
        )
        .join("")}</g><rect y="512" width="800" height="10" fill="#e8f6f0" opacity="0.5"/>`,
    ),
  },

  /* ---- Social (2) ---- */
  {
    id: "social-city-lights",
    name: "Artistic city lights and urban life",
    category: "Social",
    brightness: "dark",
    color: "#080713",
    image: scene(
      lg("s", [
        [0, "#070613"],
        [46, "#141032"],
        [78, "#2c1f52"],
        [100, "#4a2f6b"],
      ]) +
        soft("s", 12) +
        soft("t", 4),
      `<rect width="800" height="800" fill="url(#s)"/><g opacity="0.9">${(
        [
          [40, 420, 90, 380],
          [150, 340, 70, 460],
          [240, 470, 110, 330],
          [370, 300, 80, 500],
          [470, 400, 96, 400],
          [590, 350, 74, 450],
          [680, 440, 100, 360],
        ] as [number, number, number, number][]
      )
        .map(
          ([x, y, w, h]) =>
            `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0d0a1e"/>` +
            Array.from({ length: 12 })
              .map((_, i) => {
                const r = rand(x * 31 + i * 7);
                return `<rect x="${(x + 8 + r() * (w - 20)).toFixed(1)}" y="${(
                  y +
                  14 +
                  r() * (h - 30)
                ).toFixed(1)}" width="6" height="8" fill="${
                  r() > 0.5 ? "#ffd9a0" : "#9fd8ff"
                }" opacity="${(0.35 + r() * 0.55).toFixed(2)}"/>`;
              })
              .join(""),
        )
        .join("")}</g><g filter="url(#s)">${bokeh(61, 14, ["#ffd9a0", "#ff9ecb", "#9fd8ff"])}</g>`,
    ),
  },
  {
    id: "social-community-silhouettes",
    name: "People silhouettes in a community setting",
    category: "Social",
    brightness: "mid",
    color: "#1a0d18",
    image: scene(
      rg(
        "g",
        [
          [0, "#ffd6a8", 0.85],
          [40, "#a8543f", 0.5],
          [100, "#1a0d18", 0],
        ],
        0.5,
        0.44,
        0.55,
      ) +
        lg("s", [
          [0, "#150a14"],
          [100, "#241019"],
        ]) +
        soft("s", 10),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#g)"/><path d="M0 600 h800 v200 H0 z" fill="#0e060c"/><g filter="url(#s)" opacity="0.45"><ellipse cx="400" cy="596" rx="300" ry="30" fill="#ffcf9a"/></g>${[
        150, 230, 306, 386, 462, 540, 620,
      ]
        .map((x, i) => figure(x, 600, 1.55 + (i % 3) * 0.14, "#06030a"))
        .join("")}`,
    ),
  },

  /* ---- Spiritual (3) ---- */
  {
    id: "spiritual-lotus-gold",
    name: "Elegant lotus with golden light",
    category: "Spiritual",
    brightness: "mid",
    color: "#1a1006",
    image: scene(
      rg(
        "g",
        [
          [0, "#ffe9b8", 0.9],
          [34, "#d99b3c", 0.6],
          [100, "#1a1006", 0],
        ],
        0.5,
        0.5,
        0.55,
      ) +
        lg("s", [
          [0, "#150c05"],
          [100, "#2a1a08"],
        ]) +
        soft("s", 8),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#g)"/><g opacity="0.9">${[
        -70, -45, -22, 0, 22, 45, 70,
      ]
        .map(
          (rot) =>
            `<ellipse cx="400" cy="470" rx="34" ry="118" fill="#ffd98a" opacity="0.5" transform="rotate(${rot} 400 520)"/>`,
        )
        .join("")}</g><g opacity="0.85">${[-30, 0, 30]
        .map(
          (rot) =>
            `<ellipse cx="400" cy="452" rx="26" ry="92" fill="#fff3cf" opacity="0.65" transform="rotate(${rot} 400 500)"/>`,
        )
        .join(
          "",
        )}</g><ellipse cx="400" cy="556" rx="150" ry="20" fill="#ffe9b8" opacity="0.3" filter="url(#s)"/><g opacity="0.5">${particles(
        71,
        60,
      )}</g>`,
    ),
  },
  {
    id: "spiritual-temple-calm",
    name: "Peaceful temple-inspired atmosphere",
    category: "Spiritual",
    brightness: "dark",
    color: "#140a06",
    image: scene(
      rg(
        "g",
        [
          [0, "#ffd08a", 0.8],
          [38, "#8a4a18", 0.45],
          [100, "#140a06", 0],
        ],
        0.5,
        0.56,
        0.46,
      ) +
        lg("s", [
          [0, "#100704"],
          [100, "#1d0f08"],
        ]) +
        soft("s", 12),
      `<rect width="800" height="800" fill="url(#s)"/><path d="M220 700 V360 q180 -200 360 0 V700 z" fill="#1c0e07" opacity="0.9"/><rect width="800" height="800" fill="url(#g)"/><g opacity="0.7">${[
        250, 400, 550,
      ]
        .map(
          (x) =>
            `<rect x="${x - 4}" y="300" width="8" height="120" fill="#3a2110"/><circle cx="${x}" cy="432" r="12" fill="#ffcf8a" opacity="0.7"/>`,
        )
        .join(
          "",
        )}</g><path d="M400 520 q22 -40 0 -74 q-22 34 0 74 z" fill="#ffe6b0" opacity="0.95" filter="url(#s)"/><g filter="url(#s)" opacity="0.5"><ellipse cx="400" cy="620" rx="220" ry="26" fill="#ffcf8a"/></g>`,
    ),
  },
  {
    id: "spiritual-celestial-purple",
    name: "Dreamy celestial purple sky",
    category: "Spiritual",
    brightness: "dark",
    color: "#0b0620",
    image: scene(
      lg("s", [
        [0, "#080418"],
        [44, "#1c0f3d"],
        [74, "#3b1e6b"],
        [100, "#6b3a8f"],
      ]) +
        rg(
          "n",
          [
            [0, "#c9a0ff", 0.5],
            [100, "#c9a0ff", 0],
          ],
          0.32,
          0.3,
          0.42,
        ) +
        rg(
          "m",
          [
            [0, "#fff2d8", 0.9],
            [100, "#fff2d8", 0],
          ],
          0.76,
          0.2,
          0.16,
        ),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#n)"/><g opacity="0.85">${starField(
        81,
        150,
      )}</g><rect width="800" height="800" fill="url(#m)"/><path d="M608 168 a52 52 0 1 0 0 104 a40 40 0 1 1 0 -104 z" fill="#fff6e2" opacity="0.9"/><g opacity="0.4">${particles(
        83,
        70,
      )}</g>`,
    ),
  },

  /* ---- General / Abstract (1) ---- */
  {
    id: "general-abstract-gradient",
    name: "Premium purple-blue abstract gradient with subtle particles",
    category: "General",
    brightness: "mid",
    color: "#0a0a1e",
    image: scene(
      lg(
        "s",
        [
          [0, "#0a0a22"],
          [40, "#221457"],
          [70, "#45207f"],
          [100, "#0f2350"],
        ],
        1,
        1,
      ) +
        rg(
          "a",
          [
            [0, "#8f5cff", 0.55],
            [100, "#8f5cff", 0],
          ],
          0.24,
          0.28,
          0.42,
        ) +
        rg(
          "b",
          [
            [0, "#2f9bd8", 0.45],
            [100, "#2f9bd8", 0],
          ],
          0.78,
          0.72,
          0.44,
        ) +
        soft("s", 16),
      `<rect width="800" height="800" fill="url(#s)"/><rect width="800" height="800" fill="url(#a)"/><rect width="800" height="800" fill="url(#b)"/><g filter="url(#s)" opacity="0.5"><ellipse cx="240" cy="240" rx="200" ry="120" fill="#a978ff" opacity="0.35"/><ellipse cx="600" cy="560" rx="220" ry="140" fill="#3aa6e8" opacity="0.3"/></g><g opacity="0.55">${particles(
        91,
        110,
      )}</g>`,
    ),
  },
];

/* ------------------------------------------------------------------ */
/* Lookups                                                             */
/* ------------------------------------------------------------------ */

const byId = new Map(POETRY_BACKGROUNDS.map((b) => [b.id, b]));

export function findPoetryBackground(id: string | null | undefined): PoetryBackground | null {
  if (!id) return null;
  return byId.get(id) ?? null;
}

/** Resolve the stable background identifier returned by the social entry DTO. */
export function resolvePoetryBackground(
  entry: { backgroundId?: string | null } | null | undefined,
): PoetryBackground | null {
  return findPoetryBackground(entry?.backgroundId ?? null);
}

export function backgroundsByCategory(
  category: PoetryBackgroundCategory | "All",
): PoetryBackground[] {
  if (category === "All") return POETRY_BACKGROUNDS;
  return POETRY_BACKGROUNDS.filter((b) => b.category === category);
}

/** Overlay strength: bright backgrounds need a heavier dark wash to stay readable. */
export function overlayOpacity(brightness: PoetryBackground["brightness"]): number {
  if (brightness === "bright") return 0.62;
  if (brightness === "mid") return 0.46;
  return 0.34;
}
