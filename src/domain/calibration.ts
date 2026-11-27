import type { Animal, CalibrationData, HazardProfile, IntakeSample } from "./types";
import type { Outcome } from "../contracts";
import type { Rng } from "./rng";

const PLAYABLE: Array<IntakeSample["species"]> = ["dog", "cat", "bird"];

export function profileFor(cal: CalibrationData, animal: Animal): HazardProfile {
  const p = cal.profiles;
  const full = `${animal.species}|${animal.age}|${animal.breed}|${animal.color}|${animal.condition}|${animal.intake}`;
  const mid = `${animal.species}|${animal.age}|${animal.condition}`;
  const age = `${animal.species}|${animal.age}`;
  return (
    p.full[full] ??
    p.mid[mid] ??
    p.age[age] ??
    p.species[animal.species] ??
    p.global
  );
}

export function hazard(profile: HazardProfile, outcome: Outcome, day: number): number {
  const arr = profile.hazards[outcome];
  if (!arr || !arr.length) return 0;
  const idx = Math.min(arr.length - 1, Math.max(0, Math.floor(day)));
  return arr[idx] ?? 0;
}

export function sampleIntake(cal: CalibrationData, rng: Rng): IntakeSample {
  const pool = cal.intakeSamples.filter((s) => PLAYABLE.includes(s.species));
  const source = pool.length ? pool : cal.intakeSamples;
  return source[rng.int(source.length)];
}

export function intakePoolSize(cal: CalibrationData): number {
  return cal.intakeSamples.filter((s) => PLAYABLE.includes(s.species)).length;
}

export function profileCoverage(cal: CalibrationData): {
  full: number;
  mid: number;
  age: number;
  species: number;
} {
  return {
    full: Object.keys(cal.profiles.full).length,
    mid: Object.keys(cal.profiles.mid).length,
    age: Object.keys(cal.profiles.age).length,
    species: Object.keys(cal.profiles.species).length,
  };
}
