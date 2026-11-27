# Bellwether calibration

Generated 2026-11-26T14:40:27.407Z from Austin Animal Center via data.austintexas.gov (Socrata).

- Window: 2024-01-01 to 2024-12-31
- Intake rows: 11,817
- Unique animals (single intake): 10,804
- Matched to an outcome: 10,050 of 10,804 (93.0%)
- Spring sample pool: April–May 2024

## Headline numbers

| Metric | Value |
|---|---|
| Dog adoption | 63.5% |
| Cat adoption | 61.6% |
| Dog euthanasia | 2.4% |
| Cat euthanasia | 2.4% |
| Median stay, dog | 9.2 days |
| Median stay, cat | 8.9 days |
| Pit-type dogs | n=792, 55.4% adopted, 13.9-day median |
| Other dogs | n=3199, 65.5% adopted, 8.8-day median |
| Black cats | n=1299, 58.3% adopted, 8.8-day median |
| Other cats | n=4197, 62.6% adopted, 8.9-day median |
| Black dogs | n=1578, 65.9% adopted |
| Other dogs (colour) | n=2413, 61.9% adopted |
| Owner surrender | n=1508, 76.5% adopted |
| Stray | n=7276, 60.8% adopted |
| Neonatal | n=620, 70.3% transferred |
| Median stay, left within 7 days | 2.9 days (n=4500) |

Daily intake: median 30, p90 48, max 79.

Monthly intake counts: 10:985, 11:702, 12:752, 01:733, 02:820, 03:802, 04:1097, 05:1323, 06:1022, 07:844, 08:808, 09:916.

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
