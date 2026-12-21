// Original Yaarzo property board. Public game mechanics, independent names/artwork.
export type PropertySpace = {
  name: string;
  type: string;
  group?: string;
  price?: number;
  rent?: number[];
  houseCost?: number;
  mortgageValue?: number;
};
const names = [
  "Go",
  "Orchid Lane",
  "Community Chest",
  "Lotus Lane",
  "Income Tax",
  "North Station",
  "Maple Street",
  "Chance",
  "Cedar Street",
  "Pine Street",
  "Jail / Visiting",
  "Coral Road",
  "Electric Works",
  "Pearl Road",
  "Shell Road",
  "East Station",
  "Sunrise Avenue",
  "Community Chest",
  "Dawn Avenue",
  "Daybreak Avenue",
  "Free Parking",
  "Meadow Walk",
  "Chance",
  "Garden Walk",
  "Forest Walk",
  "South Station",
  "River Drive",
  "Brook Drive",
  "Water Works",
  "Lake Drive",
  "Go to Jail",
  "Amber Square",
  "Ruby Square",
  "Community Chest",
  "Garnet Square",
  "West Station",
  "Chance",
  "Moonlight Way",
  "Luxury Tax",
  "Starlight Way",
];
const specials: Record<number, string> = {
  0: "go",
  2: "community_chest",
  4: "tax",
  5: "railroad",
  7: "chance",
  10: "jail",
  12: "utility",
  15: "railroad",
  17: "community_chest",
  20: "free_parking",
  22: "chance",
  25: "railroad",
  28: "utility",
  30: "go_to_jail",
  33: "community_chest",
  35: "railroad",
  36: "chance",
  38: "tax",
};
const groups = [
  [1, 3],
  [6, 8, 9],
  [11, 13, 14],
  [16, 18, 19],
  [21, 23, 24],
  [26, 27, 29],
  [31, 32, 34],
  [37, 39],
];
export const MONOPOLY_BOARD: PropertySpace[] = names.map((name, index) => {
  const type = specials[index] ?? "property";
  if (type === "tax") return { name, type, price: index === 4 ? 200 : 100 };
  if (type === "railroad" || type === "utility") {
    const price = type === "railroad" ? 200 : 150;
    return { name, type, price, mortgageValue: price / 2 };
  }
  if (type !== "property") return { name, type };
  const group = groups.findIndex((g) => g.includes(index)),
    price = 60 + group * 40 + (index === groups[group]?.at(-1) ? 20 : 0),
    base = 2 + group * 4;
  return {
    name,
    type,
    group: `district-${group}`,
    price,
    mortgageValue: price / 2,
    houseCost: 50 * (1 + Math.floor(group / 2)),
    rent: [base, base * 5, base * 15, base * 40, base * 55, base * 70],
  };
});
