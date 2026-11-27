#!/usr/bin/env node
/**
 * Bellwether calibration pipeline.
 *
 * Pulls the Austin Animal Center intake/outcome feeds from Socrata, joins them,
 * and emits a compact empirical survival model used by the game engine.
 *
 * Source:
 *   https://data.austintexas.gov/resource/wter-evkm.json  (intakes, 2013-10-01..2025-05-04)
 *   https://data.austintexas.gov/resource/9t4d-g238.json  (outcomes, same window)
 *
 * Usage: npm run calibrate
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const INTAKES = "https://data.austintexas.gov/resource/wter-evkm.json";
const OUTCOMES = "https://data.austintexas.gov/resource/9t4d-g238.json";

const WINDOW_START = "2024-01-01T00:00:00";
const WINDOW_END = "2025-01-01T00:00:00";
const SPRING_START = "2024-04-01T00:00:00";
const SPRING_END = "2024-06-01T00:00:00";
const HORIZON = 30;

const INTAKE_FIELDS = [
  "animal_id",
  "datetime",
  "intake_type",
  "animal_type",
  "age_upon_intake",
  "breed",
  "color",
  "sex_upon_intake",
  "intake_condition",
  "found_location",
].join(",");

const OUTCOME_FIELDS = ["animal_id", "datetime", "outcome_type"].join(",");

async function fetchAll(base, fields, where) {
  const out = [];
  let offset = 0;
  const limit = 50000;
  for (;;) {
    const url =
      `${base}?$select=${fields}` +
      `&$where=${encodeURIComponent(where)}` +
      `&$order=datetime&$limit=${limit}&$offset=${offset}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`${base} -> ${res.status} ${(await res.text()).slice(0, 200)}`);
    }
    const page = await res.json();
    out.push(...page);
    process.stdout.write(`  fetched ${out.length}\r`);
    if (page.length < limit) break;
    offset += limit;
  }
  process.stdout.write("\n");
  return out;
}

function parseAgeYears(label) {
  if (!label) return 2;
  const n = Number.parseFloat(label);
  if (Number.isNaN(n)) return 2;
  if (/week/i.test(label)) return n / 52;
  if (/month/i.test(label)) return n / 12;
  if (/year/i.test(label)) return n;
  return n;
}

function ageGroup(label) {
  const y = parseAgeYears(label);
  if (y < 0.25) return "baby";
  if (y < 1) return "young";
  if (y < 8) return "adult";
  return "senior";
}

function ageLabel(label) {
  if (!label) return "unknown age";
  return label.replace(/\s+/g, " ").trim();
}

function speciesOf(animalType) {
  switch ((animalType || "").toLowerCase()) {
    case "dog":
      return "dog";
    case "cat":
      return "cat";
    case "bird":
      return "bird";
    default:
      return "other";
  }
}

function breedGroup(breed, species) {
  const b = (breed || "").toLowerCase();
  if (/pit bull|staffordshire|american bulldog|bull terrier/.test(b)) return "pit";
  if (/chihuahua|terrier|poodle|shih tzu|maltese|dachshund|pug|beagle|schnauzer|corgi|rabbit/.test(b))
    return "small";
  if (/shepherd|husky|collie|malamute|akita/.test(b)) return "shepherd";
  if (/retriever|labrador|hound|pointer|setter|spaniel/.test(b)) return "hound";
  if (/domestic/.test(b)) return "domestic";
  if (/siamese|persian|ragdoll|bengal|maine coon|sphynx/.test(b)) return "fancy";
  if (species === "cat") return "domestic";
  return "other";
}

function colorGroup(color) {
  const c = (color || "").toLowerCase();
  if (/\bblack\b/.test(c)) return "black";
  if (/\//.test(c) || /&/.test(c) || /tricolor|calico|tabby/.test(c)) return "multi";
  if (/\bwhite\b/.test(c)) return "white";
  if (/brown|chocolate|tan/.test(c)) return "brown";
  if (/grey|gray|blue|silver/.test(c)) return "grey";
  if (/orange|ginger|red|gold/.test(c)) return "ginger";
  return "other";
}

function conditionOf(condition) {
  const c = (condition || "").toLowerCase();
  if (c === "normal") return "normal";
  if (c === "injured") return "injured";
  if (c === "sick") return "sick";
  if (c === "neonatal" || c === "nursing") return "neonatal";
  if (c === "aged") return "aged";
  if (c === "feral" || c === "behavior") return "behavior";
  return "other";
}

function intakeTypeOf(type) {
  const t = (type || "").toLowerCase();
  if (t === "stray") return "stray";
  if (t === "owner surrender") return "surrender";
  if (t === "public assist") return "assist";
  if (t === "abandoned") return "abandoned";
  if (t === "wildlife") return "wildlife";
  if (t === "euthanasia request") return "euth_request";
  return "other";
}

function outcomeOf(type) {
  const t = (type || "").toLowerCase();
  if (t === "adoption" || t === "rto-adopt") return "adoption";
  if (t === "transfer") return "transfer";
  if (t === "return to owner") return "rto";
  if (t === "euthanasia") return "euthanasia";
  if (t === "died") return "died";
  return "other";
}

function daysBetween(a, b) {
  return (new Date(b).getTime() - new Date(a).getTime()) / 86400000;
}

function quantile(sorted, p) {
  if (!sorted.length) return 0;
  const i = Math.floor(p * (sorted.length - 1));
  return Math.round(sorted[i] * 10) / 10;
}

function summarise(rows) {
  if (!rows.length) return null;
  const n = rows.length;
  const counts = { adoption: 0, transfer: 0, rto: 0, euthanasia: 0, died: 0, other: 0 };
  for (const r of rows) counts[r.outcome] += 1;
  const shares = Object.fromEntries(
    Object.entries(counts).map(([k, v]) => [k, round(v / n, 4)])
  );
  const los = rows.map((r) => Math.max(0, r.los)).sort((a, b) => a - b);
  const hazards = {};
  for (const key of ["adoption", "transfer", "rto", "euthanasia", "died", "other"]) {
    const arr = [];
    for (let d = 0; d < HORIZON; d += 1) {
      const atRisk = rows.filter((r) => r.los >= d).length;
      const events = rows.filter((r) => r.outcome === key && Math.floor(r.los) === d).length;
      // Beta-ish smoothing: rare events stay rare, sparse cells don't explode.
      const h = atRisk === 0 ? 0 : (events + 0.4) / (atRisk + 3);
      arr.push(Math.min(0.6, round(h, 4)));
    }
    hazards[key] = arr;
  }
  return {
    n,
    outcomes: shares,
    counts,
    los: {
      p10: quantile(los, 0.1),
      p25: quantile(los, 0.25),
      p50: quantile(los, 0.5),
      p75: quantile(los, 0.75),
      p90: quantile(los, 0.9),
    },
    hazards,
  };
}

function round(v, dp = 2) {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
}

function pct(n, d) {
  return d ? `${((n / d) * 100).toFixed(1)}%` : "0%";
}

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function scrubLocation(loc) {
  if (!loc) return "an unknown street";
  let s = String(loc)
    .replace(/\s+in\s+.*$/i, "")
    .replace(/\s*\(.*\)\s*$/, "")
    .trim()
    .replace(/^\d+\s+/, "")
    .replace(/\b(Austin|TX)\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!s) return "an unknown street";
  return s.length > 64 ? `${s.slice(0, 61)}...` : s;
}

function profileKeys(row) {
  return {
    full: [row.species, row.age, row.breed, row.color, row.condition, row.intake].join("|"),
    mid: [row.species, row.age, row.condition].join("|"),
    age: [row.species, row.age].join("|"),
    species: row.species,
    global: "global",
  };
}

async function main() {
  console.log("Bellwether calibration — Austin Animal Center, 2024 window");
  console.log("Fetching intakes…");
  const intakes = await fetchAll(
    INTAKES,
    INTAKE_FIELDS,
    `datetime >= '${WINDOW_START}' AND datetime < '${WINDOW_END}'`
  );
  console.log("Fetching outcomes…");
  const outcomes = await fetchAll(
    OUTCOMES,
    OUTCOME_FIELDS,
    `datetime >= '${WINDOW_START}' AND datetime < '${WINDOW_END}'`
  );

  // Keep animals with exactly one intake in the window, so the join is unambiguous.
  const intakeCount = new Map();
  for (const i of intakes) intakeCount.set(i.animal_id, (intakeCount.get(i.animal_id) || 0) + 1);
  const single = intakes.filter((i) => intakeCount.get(i.animal_id) === 1);

  const outcomesByAnimal = new Map();
  for (const o of outcomes) {
    if (!outcomesByAnimal.has(o.animal_id)) outcomesByAnimal.set(o.animal_id, []);
    outcomesByAnimal.get(o.animal_id).push(o);
  }
  for (const list of outcomesByAnimal.values()) {
    list.sort((a, b) => a.datetime.localeCompare(b.datetime));
  }

  const rows = [];
  for (const i of single) {
    const list = outcomesByAnimal.get(i.animal_id);
    if (!list) continue;
    const o = list.find((x) => x.datetime >= i.datetime);
    if (!o) continue;
    const los = daysBetween(i.datetime, o.datetime);
    if (!Number.isFinite(los) || los < 0) continue;
    const species = speciesOf(i.animal_type);
    const row = {
      species,
      age: ageGroup(i.age_upon_intake),
      breed: breedGroup(i.breed, species),
      color: colorGroup(i.color),
      condition: conditionOf(i.intake_condition),
      intake: intakeTypeOf(i.intake_type),
      outcome: outcomeOf(o.outcome_type),
      los,
      datetime: i.datetime,
    };
    rows.push(row);
  }

  const matched = rows.length;
  const matchRate = round(matched / single.length, 4);

  // Aggregate at each fallback level.
  const levels = { full: new Map(), mid: new Map(), age: new Map(), species: new Map() };
  for (const row of rows) {
    const keys = profileKeys(row);
    for (const level of ["full", "mid", "age", "species"]) {
      const key = keys[level];
      if (!levels[level].has(key)) levels[level].set(key, []);
      levels[level].get(key).push(row);
    }
  }

  const minN = { full: 6, mid: 8, age: 10, species: 1 };
  const profiles = { full: {}, mid: {}, age: {}, species: {} };
  for (const level of ["full", "mid", "age", "species"]) {
    for (const [key, group] of levels[level]) {
      if (group.length < minN[level]) continue;
      profiles[level][key] = summarise(group);
    }
  }
  profiles.global = summarise(rows);

  // Spring intake pool (April–May) for the game's first scenario.
  const spring = single.filter(
    (i) => i.datetime >= SPRING_START && i.datetime < SPRING_END
  );
  const fullCounts = new Map();
  for (const i of spring) {
    const species = speciesOf(i.animal_type);
    const key = [
      species,
      ageGroup(i.age_upon_intake),
      breedGroup(i.breed, species),
      colorGroup(i.color),
      conditionOf(i.intake_condition),
      intakeTypeOf(i.intake_type),
    ].join("|");
    fullCounts.set(key, (fullCounts.get(key) || 0) + 1);
  }

  // Deterministic sample of spring intakes, stratified by nothing — just a shuffle.
  const seed = 20240515;
  let rng = seed;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const shuffled = [...spring].sort(() => rand() - 0.5);
  const intakeSamples = shuffled.slice(0, 420).map((i) => {
    const species = speciesOf(i.animal_type);
    const row = {
      species,
      age: ageGroup(i.age_upon_intake),
      breed: breedGroup(i.breed, species),
      color: colorGroup(i.color),
      condition: conditionOf(i.intake_condition),
      intake: intakeTypeOf(i.intake_type),
      ageLabel: ageLabel(i.age_upon_intake),
      breedLabel: (i.breed || "Mixed breed").replace(/\s+/g, " ").trim(),
      colorLabel: (i.color || "Unknown").replace(/\s+/g, " ").trim(),
      foundAt: scrubLocation(i.found_location),
    };
    const key = [
      row.species,
      row.age,
      row.breed,
      row.color,
      row.condition,
      row.intake,
    ].join("|");
    row.similar = fullCounts.get(key) || 1;
    return row;
  });

  // Headline diagnostics for the methodology page.
  const dogs = rows.filter((r) => r.species === "dog");
  const cats = rows.filter((r) => r.species === "cat");
  const pit = dogs.filter((r) => r.breed === "pit");
  const otherDogs = dogs.filter((r) => r.breed !== "pit");
  const blackCats = cats.filter((r) => r.color === "black");
  const otherCats = cats.filter((r) => r.color !== "black");
  const blackDogs = dogs.filter((r) => r.color === "black");
  const otherDogsColor = dogs.filter((r) => r.color !== "black");
  const surrender = rows.filter((r) => r.intake === "surrender");
  const stray = rows.filter((r) => r.intake === "stray");
  const neonatal = rows.filter((r) => r.condition === "neonatal");

  const dayCounts = new Map();
  for (const i of single) {
    const d = i.datetime.slice(0, 10);
    dayCounts.set(d, (dayCounts.get(d) || 0) + 1);
  }
  const daily = [...dayCounts.values()];
  const dailySorted = [...daily].sort((a, b) => a - b);

  const monthCounts = {};
  for (const i of single) {
    const m = i.datetime.slice(5, 7);
    monthCounts[m] = (monthCounts[m] || 0) + 1;
  }

  const stats = {
    intakes: intakes.length,
    uniqueAnimals: single.length,
    matched,
    matchRate,
    dogs: dogs.length,
    cats: cats.length,
    dogAdoption: pct(dogs.filter((r) => r.outcome === "adoption").length, dogs.length),
    catAdoption: pct(cats.filter((r) => r.outcome === "adoption").length, cats.length),
    dogEuth: pct(dogs.filter((r) => r.outcome === "euthanasia").length, dogs.length),
    catEuth: pct(cats.filter((r) => r.outcome === "euthanasia").length, cats.length),
    dogLos: round(median(dogs.map((r) => r.los)), 1),
    catLos: round(median(cats.map((r) => r.los)), 1),
    pitN: pit.length,
    pitAdoption: pct(pit.filter((r) => r.outcome === "adoption").length, pit.length),
    pitLos: round(median(pit.map((r) => r.los)), 1),
    otherDogN: otherDogs.length,
    otherDogAdoption: pct(otherDogs.filter((r) => r.outcome === "adoption").length, otherDogs.length),
    otherDogLos: round(median(otherDogs.map((r) => r.los)), 1),
    blackCatN: blackCats.length,
    blackCatAdoption: pct(blackCats.filter((r) => r.outcome === "adoption").length, blackCats.length),
    blackCatLos: round(median(blackCats.map((r) => r.los)), 1),
    otherCatN: otherCats.length,
    otherCatAdoption: pct(otherCats.filter((r) => r.outcome === "adoption").length, otherCats.length),
    otherCatLos: round(median(otherCats.map((r) => r.los)), 1),
    blackDogN: blackDogs.length,
    blackDogAdoption: pct(blackDogs.filter((r) => r.outcome === "adoption").length, blackDogs.length),
    otherDogColorN: otherDogsColor.length,
    otherDogColorAdoption: pct(
      otherDogsColor.filter((r) => r.outcome === "adoption").length,
      otherDogsColor.length
    ),
    surrenderN: surrender.length,
    surrenderAdoption: pct(surrender.filter((r) => r.outcome === "adoption").length, surrender.length),
    strayN: stray.length,
    strayAdoption: pct(stray.filter((r) => r.outcome === "adoption").length, stray.length),
    neonatalN: neonatal.length,
    neonatalTransfer: pct(
      neonatal.filter((r) => r.outcome === "transfer").length,
      neonatal.length
    ),
    dailyMedian: dailySorted[Math.floor(dailySorted.length / 2)],
    dailyP90: dailySorted[Math.floor(dailySorted.length * 0.9)],
    dailyMax: dailySorted[dailySorted.length - 1],
    los7Median: round(median(rows.filter((r) => r.los <= 7).map((r) => r.los)), 1),
    los7N: rows.filter((r) => r.los <= 7).length,
    monthCounts,
    global: profiles.global.outcomes,
  };

  const out = {
    meta: {
      source: "Austin Animal Center via data.austintexas.gov (Socrata)",
      intakesUrl: INTAKES,
      intakesPage: "https://data.austintexas.gov/d/wter-evkm",
      outcomesUrl: OUTCOMES,
      window: "2024-01-01 to 2024-12-31",
      springWindow: "2024-04-01 to 2024-05-31",
      generatedAt: new Date().toISOString(),
      intakeRows: intakes.length,
      uniqueAnimals: single.length,
      matched,
      matchRate,
      note:
        "Empirical survival model. Not a forecast for any real shelter. Profiles are aggregates; animals in the game are fictional composites.",
    },
    stats,
    profiles,
    intakeSamples,
  };

  const outPath = resolve(ROOT, "src/data/calibration.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(out));
  console.log(`\nWrote ${outPath}`);

  const md = renderMarkdown(stats, out.meta);
  writeFileSync(resolve(__dirname, "calibration.md"), md);
  console.log(`Wrote ${resolve(__dirname, "calibration.md")}`);
  console.log(`\nProfiles: full ${Object.keys(profiles.full).length}, mid ${Object.keys(profiles.mid).length}, age ${Object.keys(profiles.age).length}, species ${Object.keys(profiles.species).length}`);
  console.log(`Samples: ${intakeSamples.length}; match rate ${(matchRate * 100).toFixed(1)}%; adoption ${(stats.global.adoption * 100).toFixed(1)}%`);
}

function renderMarkdown(s, meta) {
  return `# Bellwether calibration

Generated ${meta.generatedAt} from ${meta.source}.

- Window: ${meta.window}
- Intake rows: ${meta.intakeRows.toLocaleString()}
- Unique animals (single intake): ${meta.uniqueAnimals.toLocaleString()}
- Matched to an outcome: ${meta.matched.toLocaleString()} of ${meta.uniqueAnimals.toLocaleString()} (${(meta.matchRate * 100).toFixed(1)}%)
- Spring sample pool: April–May 2024

## Headline numbers

| Metric | Value |
|---|---|
| Dog adoption | ${s.dogAdoption} |
| Cat adoption | ${s.catAdoption} |
| Dog euthanasia | ${s.dogEuth} |
| Cat euthanasia | ${s.catEuth} |
| Median stay, dog | ${s.dogLos} days |
| Median stay, cat | ${s.catLos} days |
| Pit-type dogs | n=${s.pitN}, ${s.pitAdoption} adopted, ${s.pitLos}-day median |
| Other dogs | n=${s.otherDogN}, ${s.otherDogAdoption} adopted, ${s.otherDogLos}-day median |
| Black cats | n=${s.blackCatN}, ${s.blackCatAdoption} adopted, ${s.blackCatLos}-day median |
| Other cats | n=${s.otherCatN}, ${s.otherCatAdoption} adopted, ${s.otherCatLos}-day median |
| Black dogs | n=${s.blackDogN}, ${s.blackDogAdoption} adopted |
| Other dogs (colour) | n=${s.otherDogColorN}, ${s.otherDogColorAdoption} adopted |
| Owner surrender | n=${s.surrenderN}, ${s.surrenderAdoption} adopted |
| Stray | n=${s.strayN}, ${s.strayAdoption} adopted |
| Neonatal | n=${s.neonatalN}, ${s.neonatalTransfer} transferred |
| Median stay, left within 7 days | ${s.los7Median} days (n=${s.los7N}) |

Daily intake: median ${s.dailyMedian}, p90 ${s.dailyP90}, max ${s.dailyMax}.

Monthly intake counts: ${Object.entries(s.monthCounts).map(([m, c]) => `${m}:${c}`).join(", ")}.

## Method

1. Fetch intakes and outcomes for 2024.
2. Keep animals with exactly one intake in the window (removes ambiguous joins; repeat-intake animals are a separate "returns" event in the game).
3. Match each intake to the first outcome at or after the intake timestamp.
4. Derive species, age group, breed group, colour group, condition, intake type, outcome type, and length of stay.
5. Aggregate at four fallback levels: full profile → species+age+condition → species+age → species → global.
6. Compute outcome shares, length-of-stay quantiles, and 30-day daily hazard arrays with Beta smoothing.

## Caveats

- Austin is a large, largely no-kill shelter. Its outcome mix is not universal.
- The feed changed source systems on 2025-05-05; this calibration stays inside the stable historical window.
- Profiles are aggregates, not predictions about individual animals.
- The game uses a fictional city; the methodology page must say the numbers are real but the shelter is not.
`;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
