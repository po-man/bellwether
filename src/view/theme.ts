import type {
  AgeGroup,
  BreedGroup,
  ColorGroup,
  Condition,
  IntakeType,
  Species,
} from "../contracts";

export const PALETTE = {
  ink: "#211d19",
  inkSoft: "#4a4239",
  paper: "#f3ebdd",
  paper2: "#e9deca",
  paper3: "#dccdb2",
  rust: "#c4552d",
  rustSoft: "#d98362",
  sage: "#7c8b6f",
  sageSoft: "#a9b59b",
  amber: "#e0a33e",
  blue: "#5f7f8f",
  red: "#a63a2b",
  green: "#4f6b4a",
  white: "#fffaf0",
} as const;

export const COAT: Record<ColorGroup, number> = {
  black: 0x2b2723,
  white: 0xf1e7d4,
  brown: 0x9a6a43,
  grey: 0x8c8a82,
  ginger: 0xd1843f,
  multi: 0xb98a5e,
  other: 0x8a7a66,
};

export const COAT_CSS: Record<ColorGroup, string> = {
  black: "#2b2723",
  white: "#f1e7d4",
  brown: "#9a6a43",
  grey: "#8c8a82",
  ginger: "#d1843f",
  multi: "#b98a5e",
  other: "#8a7a66",
};

export const SPECIES_LABEL: Record<Species, string> = {
  dog: "Dog",
  cat: "Cat",
  bird: "Bird",
};

export const AGE_LABEL: Record<AgeGroup, string> = {
  baby: "Baby",
  young: "Young",
  adult: "Adult",
  senior: "Senior",
};

export const BREED_LABEL: Record<BreedGroup, string> = {
  pit: "Pit-type",
  small: "Small breed",
  shepherd: "Shepherd-type",
  hound: "Hound/retriever",
  domestic: "Domestic",
  fancy: "Fancy breed",
  other: "Mixed",
};

export const CONDITION_LABEL: Record<Condition, string> = {
  normal: "Healthy",
  injured: "Injured",
  sick: "Sick",
  neonatal: "Neonatal",
  aged: "Aged",
  behavior: "Behavioural",
  other: "Unknown",
};

export const INTAKE_LABEL: Record<IntakeType, string> = {
  stray: "Stray",
  surrender: "Owner surrender",
  assist: "Public assist",
  abandoned: "Abandoned",
  wildlife: "Wildlife",
  other: "Transfer",
};

export const FOSTER_LABEL = {
  bottle: "Bottle-feeder",
  dog: "Dog foster",
  quiet: "Quiet room",
} as const;

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function stressWord(stress: number): string {
  if (stress >= 80) return "breaking down";
  if (stress >= 60) return "stressed";
  if (stress >= 40) return "settling";
  return "calm";
}

export function daySky(day: number, maxDays: number): number {
  return Math.min(1, Math.max(0, (day - 1) / Math.max(1, maxDays - 1)));
}
