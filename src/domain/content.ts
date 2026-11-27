import type { Adopter, Animal, IntakeSample } from "./types";
import type { AgeGroup, BreedGroup, Condition, IntakeType, Species } from "../contracts";
import { makeRng, weightedPick, type Rng } from "./rng";

const DOG_NAMES = [
  "Biscuit", "Pepper", "Juno", "Otis", "Mabel", "Rufus", "Cleo", "Bruno", "Sadie",
  "Waffles", "Nova", "Bear", "Pip", "Hazel", "Archie", "Luna", "Theo", "Winnie",
  "Scout", "Ziggy", "Moss", "Dill", "Frankie", "Gus", "Marlow",
];

const CAT_NAMES = [
  "Miso", "Olive", "Pepper", "Juniper", "Socks", "Clementine", "Basil", "Nori",
  "Poppy", "Gus", "Moon", "Tilly", "Fig", "Comet", "Marlow", "Sable", "Plum",
  "Otter", "Cleo", "Ash", "Mackerel", "Clove", "Button", "Wren",
];

const BIRD_NAMES = ["Kiwi", "Mango", "Pixel", "Pip", "Juniper", "Saffron"];
const PET_NAMES = [...DOG_NAMES, ...CAT_NAMES, ...BIRD_NAMES];

const HUMAN_NAMES = [
  "Rae", "Dev", "Mira", "Jonah", "Priya", "Cal", "Iris", "Noor", "Tomas",
  "Bea", "Sami", "Ada", "Ellis", "Nadia", "Wren", "Hugo", "Mae", "Sasha",
  "Kit", "Leah", "Omar", "Faye", "Ben", "Imani",
];

const LOCATIONS = [
  "Riverside Ave",
  "the north-side clinic",
  "Larkspur Park",
  "the 4B bus loop",
  "the Ledger loading dock",
  "the old cannery",
  "Mercer Street",
  "the community garden",
  "Foundry Lane",
  "the library steps",
];

const SURNAMES = ["Okafor", "Lin", "Brennan", "Reyes", "Haddad", "Novak", "Cole", "Ito", "Mensah", "Quinn"];

function uniqueName(rng: Rng, pool: string[], used: Set<string>): string {
  const shuffled = rng.shuffle(pool);
  for (const name of shuffled) {
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const base = rng.pick(pool);
  for (let i = 2; i < 20; i += 1) {
    const candidate = `${base} ${i}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return `${base} ${Date.now()}`;
}

function speciesLabels(species: Species): { fallbackBreed: string; fallbackAge: string } {
  if (species === "dog") return { fallbackBreed: "Mixed breed", fallbackAge: "adult" };
  if (species === "cat") return { fallbackBreed: "Domestic shorthair", fallbackAge: "adult" };
  return { fallbackBreed: "Small bird", fallbackAge: "adult" };
}


export function makeAnimal(
  sample: IntakeSample,
  rng: Rng,
  day: number,
  index: number,
  usedNames: Set<string>
): Animal {
  const pool = sample.species === "dog" ? DOG_NAMES : sample.species === "cat" ? CAT_NAMES : BIRD_NAMES;
  const name = uniqueName(rng, pool, usedNames);
  const labels = speciesLabels(sample.species);
  const caseNo = `A${7000 + rng.int(2999)}`;
  const stressBase =
    sample.condition === "injured" || sample.condition === "sick"
      ? 46
      : sample.condition === "neonatal"
        ? 22
        : sample.age === "senior"
          ? 38
          : 30;
  return {
    id: `a${day}-${index}-${rng.int(9999)}`,
    name,
    species: sample.species,
    age: sample.age,
    breed: sample.breed,
    color: sample.color,
    condition: sample.condition,
    intake: sample.intake,
    ageLabel: sample.ageLabel || labels.fallbackAge,
    breedLabel: sample.breedLabel || labels.fallbackBreed,
    colorLabel: sample.colorLabel || "Unknown",
    foundAt: sample.foundAt || "an unknown street",
    caseNo,
    similar: Math.max(1, sample.similar),
    sex: rng.chance(0.5) ? "female" : "male",
    dayIn: day,
    daysInShelter: 0,
    stress: stressBase + rng.int(12),
    status: "kennel",
    slotId: null,
    bioDays: 0,
    medicalDays: 0,
    adoptionBoost: 1,
    isNew: true,
  };
}

const ADOPTER_QUOTES: Record<string, string[]> = {
  "dog:any": ["quote.dog.any.1", "quote.dog.any.2", "quote.dog.any.3"],
  "dog:baby": ["quote.dog.baby.1", "quote.dog.baby.2"],
  "dog:young": ["quote.dog.young.1", "quote.dog.young.2"],
  "dog:adult": ["quote.dog.adult.1", "quote.dog.adult.2"],
  "dog:senior": ["quote.dog.senior.1", "quote.dog.senior.2"],
  "cat:any": ["quote.cat.any.1", "quote.cat.any.2"],
  "cat:baby": ["quote.cat.baby.1", "quote.cat.baby.2"],
  "cat:young": ["quote.cat.young.1", "quote.cat.young.2"],
  "cat:adult": ["quote.cat.adult.1", "quote.cat.adult.2"],
  "cat:senior": ["quote.cat.senior.1", "quote.cat.senior.2"],
};

export function makeAdopter(rng: Rng, day: number, usedNames: Set<string>): Adopter {
  const species: Species = rng.chance(0.56) ? "dog" : "cat";
  const age = weightedPick<AgeGroup | "any">(rng, [
    ["baby", 18],
    ["young", 28],
    ["adult", 32],
    ["senior", 12],
    ["any", 10],
  ]);
  let breed: BreedGroup | "any" = "any";
  if (species === "dog") {
    breed = weightedPick<BreedGroup | "any">(rng, [
      ["pit", 14],
      ["small", 24],
      ["any", 62],
    ]);
  }
  const color: ColorGroupOrAny = species === "cat" && rng.chance(0.1) ? "black" : "any";
  const key = `${species}:${age === "any" ? "any" : age}`;
  const quote = rng.pick(ADOPTER_QUOTES[key] ?? ADOPTER_QUOTES[`${species}:any`]);
  const first = uniqueName(rng, HUMAN_NAMES, usedNames);
  const name = `${first} ${rng.pick(SURNAMES)}`;
  return {
    id: `ad-${day}-${rng.int(9999)}`,
    name,
    quote,
    species,
    age,
    breed,
    color,
  };
}

type ColorGroupOrAny = Adopter["color"];

export function makeInitialRng(seed: number): Rng {
  return makeRng(seed, 0);
}

export function fallbackFoundAt(rng: Rng): string {
  return rng.pick(LOCATIONS);
}

export function allPetNames(): string[] {
  return PET_NAMES;
}
