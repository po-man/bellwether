import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AdopterVM,
  AnimalVM,
  GameViewModel,
  MatchPreview,
} from "../../contracts";
import type { GameApi } from "../api";
import { shareFrontPage } from "../share";
import { drawReportPoster, POSTER_HEIGHT, POSTER_WIDTH } from "../report-poster";
import {
  AGE_LABEL,
  BREED_LABEL,
  SPECIES_LABEL,
  initials,
} from "../theme";
import { AnimalAvatar, FosterChip, Meter, Modal, Tag } from "./ui";

export function IntroModal({
  open,
  vm,
  onClose,
}: {
  open: boolean;
  vm: GameViewModel;
  onClose: () => void;
}) {
  return (
    <Modal open={open} className="modal-intro" labelledBy="intro-title">
      <div className="intro-stamp">OPEN ADMISSION</div>
      <p className="eyebrow">Bellwether Community Shelter · North Wing</p>
      <h1 id="intro-title">Bellwether</h1>
      <p className="intro-sub">Seven days. One shelter.</p>
      <p className="intro-copy">{vm.scenario.intro}</p>
      <ol className="how-list">
        {vm.scenario.howTo.slice(0, 3).map((line, i) => (
          <li key={line}>
            <span>{i + 1}</span>
            {line}
          </li>
        ))}
      </ol>
      <p className="fine">{vm.scenario.contentWarning}</p>
      <button type="button" className="primary-btn wide" onClick={onClose}>
        Begin the week
      </button>
    </Modal>
  );
}

export function HelpModal({
  open,
  vm,
  onClose,
}: {
  open: boolean;
  vm: GameViewModel;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} className="modal-help" labelledBy="help-title">
      <p className="eyebrow">The short version</p>
      <h2 id="help-title">How the week works</h2>
      <div className="help-grid">
        <div>
          <span className="help-num">01</span>
          <strong>Read the room</strong>
          <p>Tap an animal on the floor plan. Its record opens on the right.</p>
        </div>
        <div>
          <span className="help-num">02</span>
          <strong>Spend two actions</strong>
          <p>Foster, clinic, transfer, or refresh a bio. The adoption floor is free.</p>
        </div>
        <div>
          <span className="help-num">03</span>
          <strong>Work the desk</strong>
          <p>Adopters arrive with preferences. A good match goes home; a bad one leaves.</p>
        </div>
        <div>
          <span className="help-num">04</span>
          <strong>End the day</strong>
          <p>Overnight, stress and the real outcome odds do their work. Then read the report.</p>
        </div>
      </div>
      <p className="fine">{vm.scenario.contentWarning}</p>
      <button type="button" className="primary-btn wide" onClick={onClose}>
        Back to the floor
      </button>
    </Modal>
  );
}

export function NightReportModal({
  vm,
  onNext,
}: {
  vm: GameViewModel;
  onNext: () => void;
}) {
  const report = vm.report;
  return (
    <Modal open={!!report} className="modal-report" labelledBy="report-title">
      {report && (
        <article className="newspaper">
          <div className="masthead">THE BELLWETHER LEDGER</div>
          <div className="dateline">
            <span>{vm.scenario.dayNames[(report.day - 1) % vm.scenario.dayNames.length]}</span>
            <span>Night desk · Day {report.day}</span>
            <span>Price: one favour</span>
          </div>
          <h2 id="report-title">{report.headline}</h2>
          <div className="report-lines">
            {report.lines.map((line) => (
              <div key={line.label}>
                <span>{line.label}</span>
                <strong className={line.tone ? `tone-${line.tone}` : ""}>{line.value}</strong>
              </div>
            ))}
          </div>
          {report.notes.length > 0 && (
            <ul className="report-notes">
              {report.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          {report.realNote && (
            <aside className="real-note">
              <span>From the archive</span>
              {report.realNote}
            </aside>
          )}
          <button type="button" className="primary-btn wide" onClick={onNext}>
            {report.nextLabel}
          </button>
        </article>
      )}
    </Modal>
  );
}

function ReportPoster({ vm }: { vm: GameViewModel }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const report = vm.finalReport;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawReportPoster(ctx, vm);
  }, [vm]);

  return (
    <>
      <canvas
        ref={canvasRef}
        width={POSTER_WIDTH}
        height={POSTER_HEIGHT}
        className="report-poster"
        style={{ aspectRatio: `${POSTER_WIDTH} / ${POSTER_HEIGHT}` }}
        aria-label="Bellwether weekly report poster"
      />
      {report && (
        <div className="sr-only">
          <h2>{report.headline}</h2>
          <p>{report.deck}</p>
          <ul>
            {report.lines.map((line) => (
              <li key={line.label}>
                {line.label}: {line.value}
              </li>
            ))}
          </ul>
          <ul>
            {report.comparisons.map((comparison) => (
              <li key={comparison.label}>
                {comparison.label}: you {comparison.you}, the 2024 records{" "}
                {comparison.real}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function ReportSources({ vm }: { vm: GameViewModel }) {
  const report = vm.finalReport;
  if (!report) return null;
  const [source, window, records, matched, method] = report.sources;

  return (
    <section className="report-sources" aria-labelledby="report-sources-title">
      <h3 id="report-sources-title">The numbers behind the week</h3>
      <dl className="report-sources-grid">
        {[source, window, records, matched].map((entry) =>
          entry ? (
            <div className="report-source" key={entry.label}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ) : null
        )}
        {method && (
          <div className="report-source report-source-method">
            <dt>{method.label}</dt>
            <dd>{method.value}</dd>
          </div>
        )}
      </dl>
      <p className="report-caveat">{report.caveat}</p>
    </section>
  );
}

function FinalReportActions({
  vm,
  onArchive,
  onNewWeek,
}: {
  vm: GameViewModel;
  onArchive: () => void;
  onNewWeek: () => void;
}) {
  const report = vm.finalReport;
  const [sharing, setSharing] = useState(false);
  if (!report) return null;

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await shareFrontPage(vm);
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="final-actions">
      <button type="button" className="primary-btn" onClick={onShare} disabled={sharing}>
        {sharing ? "Preparing the page…" : "Save and Share"}
      </button>
      <button type="button" className="ghost-btn" onClick={onArchive}>
        Open the archive
      </button>
      <a className="ghost-btn" href={report.cta.url} target="_blank" rel="noreferrer">
        {report.cta.label}
      </a>
      <button type="button" className="ghost-btn" onClick={onNewWeek}>
        Play another week
      </button>
    </div>
  );
}

export function FinalReportModal({
  vm,
  isPhone,
  onArchive,
  onNewWeek,
}: {
  vm: GameViewModel;
  isPhone: boolean;
  onArchive: () => void;
  onNewWeek: () => void;
}) {
  const report = vm.finalReport;
  return (
    <Modal
      open={!!report}
      className={`modal-final${isPhone ? " modal-final-mobile" : ""}`}
      labelledBy="final-title"
    >
      {report && (
        isPhone ? (
          <div className="mobile-report">
            <h2 id="final-title" className="sr-only">
              {report.headline}
            </h2>
            <ReportPoster vm={vm} />
            <FinalReportActions vm={vm} onArchive={onArchive} onNewWeek={onNewWeek} />
            <ReportSources vm={vm} />
          </div>
        ) : (
          <article className="newspaper final">
            <div className="masthead">THE BELLWETHER LEDGER</div>
            <div className="dateline">
              <span>Sunday edition</span>
              <span>Day {vm.maxDays} of {vm.maxDays}</span>
            </div>
            <h2 id="final-title">{report.headline}</h2>
            <p className="final-deck">{report.deck}</p>
            <div className="final-grid">
              <div className="final-lines">
                {report.lines.map((line) => (
                  <div key={line.label}>
                    <span>{line.label}</span>
                    <strong>{line.value}</strong>
                  </div>
                ))}
              </div>
              <div className="final-compare">
                <h3>You / the 2024 records</h3>
                {report.comparisons.map((c) => (
                  <div key={c.label} className="compare-row">
                    <span>{c.label}</span>
                    <strong>{c.you}</strong>
                    <em>{c.real}</em>
                  </div>
                ))}
              </div>
            </div>
            <FinalReportActions vm={vm} onArchive={onArchive} onNewWeek={onNewWeek} />
            <ReportSources vm={vm} />
            <p className="fine">
              Bellwether is invented. The probabilities are not. Every animal in the game is a
              composite; the archive has the real aggregates.
            </p>
          </article>
        )
      )}
    </Modal>
  );
}

export function ArchiveModal({
  open,
  vm,
  onClose,
}: {
  open: boolean;
  vm: GameViewModel;
  onClose: () => void;
}) {
  const stats = vm.archive.stats;
  const numeric = (value: string) => Number.parseFloat(value.replace("%", "")) || 0;
  return (
    <Modal open={open} onClose={onClose} className="modal-archive" labelledBy="archive-title">
      <p className="eyebrow">The arithmetic</p>
      <h2 id="archive-title">The archive</h2>
      <p className="archive-lead">
        Bellwether is a fictional city. Its shelter's odds are estimated from real intake and
        outcome records. This is the back of the front page.
      </p>

      <div className="archive-bars">
        <div>
          <span>Dog adoption</span>
          <div className="bar">
            <i style={{ width: `${numeric(stats.dogAdoption)}%` }} />
          </div>
          <strong>{stats.dogAdoption}</strong>
        </div>
        <div>
          <span>Cat adoption</span>
          <div className="bar">
            <i style={{ width: `${numeric(stats.catAdoption)}%` }} />
          </div>
          <strong>{stats.catAdoption}</strong>
        </div>
        <div>
          <span>Pit-type dogs</span>
          <div className="bar">
            <i style={{ width: `${numeric(stats.pitAdoption)}%` }} />
          </div>
          <strong>{stats.pitAdoption}</strong>
        </div>
      </div>

      <div className="archive-grid">
        {vm.archive.stats && (
          <>
            <div><span>Median stay, dog</span><strong>{stats.dogLos} days</strong></div>
            <div><span>Median stay, cat</span><strong>{stats.catLos} days</strong></div>
            <div><span>Pit-type stay</span><strong>{stats.pitLos} days</strong></div>
            <div><span>Black cat adoption</span><strong>{stats.blackCatAdoption}</strong></div>
            <div><span>Other cat adoption</span><strong>{stats.otherCatAdoption}</strong></div>
            <div><span>Owner surrender</span><strong>{stats.surrenderAdoption}</strong></div>
            <div><span>Stray</span><strong>{stats.strayAdoption}</strong></div>
            <div><span>Neonatal</span><strong>{stats.neonatalTransfer}</strong></div>
            <div><span>Daily intake, median</span><strong>{stats.dailyMedian}</strong></div>
            <div><span>Daily intake, p90</span><strong>{stats.dailyP90}</strong></div>
          </>
        )}
      </div>

      <div className="archive-method">
        <h3>Method</h3>
        <p>
          {vm.archive.meta.source}. Window: {vm.archive.meta.window}. {vm.archive.meta.intakeRows.toLocaleString()} intake
          rows; {vm.archive.meta.matched.toLocaleString()} matched to an outcome (
          {Math.round(vm.archive.meta.matchRate * 100)}%). The game uses an empirical survival
          model with four fallback levels. It is not a forecast for any real shelter.
        </p>
        <p>
          <a href={vm.archive.meta.sourceUrl} target="_blank" rel="noreferrer">
            Open the source data
          </a>
        </p>
        <p className="fine">{vm.archive.meta.note}</p>
      </div>

      <button type="button" className="primary-btn wide" onClick={onClose}>
        Back to the week
      </button>
    </Modal>
  );
}

function collectAnimals(vm: GameViewModel): AnimalVM[] {
  const map = new Map<string, AnimalVM>();
  for (const k of vm.kennels) if (k.animal) map.set(k.animal.id, k.animal);
  for (const f of vm.fosters) if (f.animal) map.set(f.animal.id, f.animal);
  for (const a of vm.overflow) map.set(a.id, a);
  for (const a of vm.newcomers) map.set(a.id, a);
  return [...map.values()];
}

function matchLabel(preview: MatchPreview): string {
  if (preview.label === "strong") return "Strong match";
  if (preview.label === "possible") return "Possible";
  return "Long shot";
}

export function MatchModal({
  open,
  vm,
  adopterId,
  api,
  onClose,
}: {
  open: boolean;
  vm: GameViewModel;
  adopterId: string | null;
  api: GameApi;
  onClose: () => void;
}) {
  const [snapshot, setSnapshot] = useState<AdopterVM | null>(null);
  const adopter = vm.adopters.find((a) => a.id === adopterId) ?? snapshot;
  const [result, setResult] = useState<{ success: boolean; text: string; animal: AnimalVM } | null>(
    null
  );

  useEffect(() => {
    setResult(null);
    setSnapshot(vm.adopters.find((a) => a.id === adopterId) ?? null);
    // The adopter is removed after a match; the snapshot keeps the result visible.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adopterId]);

  const options = useMemo(() => {
    if (!adopter) return [];
    return collectAnimals(vm)
      .filter((animal) => animal.species === adopter.species && animal.status !== "medical")
      .map((animal) => ({
        animal,
        preview: api.previewMatch(adopter.id, animal.id),
      }))
      .filter((row): row is { animal: AnimalVM; preview: MatchPreview } => !!row.preview)
      .sort((a, b) => b.preview.score - a.preview.score);
  }, [adopter, vm, api]);

  const introduce = (animal: AnimalVM) => {
    if (!adopter) return;
    const r = api.serveAdopter(adopter.id, animal.id);
    if (r) setResult({ ...r, animal });
  };

  return (
    <Modal
      open={open && !!adopter}
      onClose={onClose}
      className="modal-match"
      labelledBy="match-title"
    >
      {adopter && (
        <>
          <div className="match-head">
            <span className="adopter-initials large">{initials(adopter.name)}</span>
            <div>
              <p className="eyebrow">At the desk</p>
              <h2 id="match-title">{adopter.name}</h2>
              <p className="adopter-quote">“{adopter.quote}”</p>
            </div>
          </div>
          <div className="adopter-prefs">
            <Tag tone="neutral">{SPECIES_LABEL[adopter.species]}</Tag>
            <Tag tone="neutral">{adopter.age === "any" ? "Any age" : AGE_LABEL[adopter.age]}</Tag>
            {adopter.breed !== "any" && <Tag tone="neutral">{BREED_LABEL[adopter.breed]}</Tag>}
            {adopter.color === "black" && <Tag tone="neutral">Black coat</Tag>}
          </div>

          {result ? (
            <div className={`match-result ${result.success ? "is-good" : "is-bad"}`}>
              <AnimalAvatar animal={result.animal} size={46} />
              <div className="match-result-copy">
                <h3>{result.success ? "It worked." : "It wasn't the match."}</h3>
                <p>{result.text}</p>
              </div>
              <button type="button" className="primary-btn match-continue" onClick={onClose}>
                Continue
              </button>
            </div>
          ) : (
            <>
              <p className="match-note">
                One visit. If the introduction doesn't work, they leave and the animal stays.
              </p>
              <div className="match-list">
                {options.length === 0 && (
                  <p className="empty-note">No {SPECIES_LABEL[adopter.species].toLowerCase()} is available right now.</p>
                )}
                {options.map(({ animal, preview }) => (
                  <article key={animal.id} className="match-row">
                    <AnimalAvatar animal={animal} size={38} />
                    <div className="match-main">
                      <strong>{animal.name}</strong>
                      <span>
                        {AGE_LABEL[animal.age]} · {animal.breedLabel} · {animal.daysInShelter}d
                      </span>
                      <div className="match-meter">
                        <Meter
                          value={preview.score * 100}
                          tone={preview.label === "strong" ? "good" : preview.label === "possible" ? "info" : "bad"}
                        />
                        <em>{matchLabel(preview)}</em>
                      </div>
                      <ul>
                        {preview.reasons.slice(0, 3).map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                    <button type="button" className="ghost-btn small" onClick={() => introduce(animal)}>
                      Introduce
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

export function FosterModal({
  open,
  vm,
  animal,
  onChoose,
  onClose,
}: {
  open: boolean;
  vm: GameViewModel;
  animal: AnimalVM | null;
  onChoose: (slotId: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open && !!animal} onClose={onClose} className="modal-foster" labelledBy="foster-title">
      {animal && (
        <>
          <p className="eyebrow">Foster placement</p>
          <h2 id="foster-title">Where does {animal.name} go?</h2>
          <p className="match-note">
            Fostering frees a kennel and lowers stress. It costs one staff action.
          </p>
          <div className="foster-options">
            {vm.fosters.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`foster-option${f.compatible ? " is-compatible" : ""}`}
                disabled={!f.compatible}
                onClick={() => onChoose(f.id)}
              >
                <FosterChip foster={f} />
                <span className="foster-reason">
                  {f.animal
                    ? `Already with ${f.animal.name}`
                    : f.compatible
                      ? "Open and compatible"
                      : f.kind === "bottle"
                        ? "Bottle-feeders only"
                        : f.kind === "dog"
                          ? "Dogs only"
                          : "Cats and seniors"}
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="ghost-btn wide" onClick={onClose}>
            Cancel
          </button>
        </>
      )}
    </Modal>
  );
}

export function ConfirmModal({
  open,
  title,
  body,
  confirmLabel,
  tone = "neutral",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  tone?: "neutral" | "bad";
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} className="modal-confirm" labelledBy="confirm-title">
      <p className="eyebrow">Are you sure</p>
      <h2 id="confirm-title">{title}</h2>
      <p className="match-note">{body}</p>
      <div className="confirm-actions">
        <button type="button" className="ghost-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={tone === "bad" ? "danger-btn" : "primary-btn"}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function TruthModal({
  open,
  animal,
  onClose,
  onArchive,
}: {
  open: boolean;
  animal: AnimalVM | null;
  onClose: () => void;
  onArchive: () => void;
}) {
  return (
    <Modal open={open && !!animal} onClose={onClose} className="modal-truth" labelledBy="truth-title">
      {animal && (
        <>
          <p className="eyebrow">Case {animal.caseNo}</p>
          <h2 id="truth-title">This animal is a composite.</h2>
          <div className="truth-body">
            <AnimalAvatar animal={animal} size={54} />
            <p>
              {animal.name} is a fictional animal assembled from <strong>{animal.similar}</strong>{" "}
              real {animal.similar === 1 ? "record" : "records"} with the same profile. The odds behind the week are real: intake and
              outcome records from a large no-kill shelter, 2024. The archive has the aggregates.
            </p>
          </div>
          <div className="confirm-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              Back to the record
            </button>
            <button type="button" className="primary-btn" onClick={onArchive}>
              Open the archive
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

export function AdopterChip({ adopter }: { adopter: AdopterVM }) {
  return (
    <span className="adopter-inline">
      {initials(adopter.name)} · {adopter.name}
    </span>
  );
}

const ACTION_GLOSSARY = [
  {
    title: "Adoption floor",
    meta: "free · 0 AP",
    body:
      "Moves the animal from its kennel to the front room. Adopters and walk-in visitors are more likely to notice it. The kennel stays occupied, so this buys attention, not space.",
  },
  {
    title: "Foster",
    meta: "1 AP · free",
    body:
      "Sends the animal to a volunteer home. This frees a kennel, lowers stress and reduces crowding. The home must fit: a bottle-feeder for neonates, a dog home for dogs, a quiet room for cats and seniors.",
  },
  {
    title: "Clinic",
    meta: "1 AP · $120",
    body:
      "A medical check and a quiet run. The animal is off the front room for two days, then returns with a better chance of being chosen. Useful for the injured, the sick, and the overlooked.",
  },
  {
    title: "Partner transfer",
    meta: "1 AP · $75",
    body:
      "A partner rescue takes the animal today. It frees a kennel immediately and counts as a live outcome. It is the cleanest answer to a full corridor when adoption is not moving.",
  },
  {
    title: "New bio",
    meta: "1 AP · $40",
    body:
      "Better photos and a warmer write-up. Raises the animal's match chance for three days and lowers stress a little. The effect is temporary: the words have to be fresh.",
  },
  {
    title: "Euthanise",
    meta: "1 AP · morale −15",
    body:
      "Only available when the medical or behavioural case is beyond the shelter. It costs morale and appears in the weekly report. The game does not hide it, and it is not a space-management tool.",
  },
];

export function ActionsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} className="modal-actions" labelledBy="actions-title">
      <p className="eyebrow">Reference</p>
      <h2 id="actions-title">What the actions do</h2>
      <p className="match-note">
        The short version lives under each button. This is the longer version, without the
        numbers that belong in the archive.
      </p>
      <div className="action-glossary">
        {ACTION_GLOSSARY.map((entry) => (
          <article key={entry.title}>
            <h3>{entry.title}</h3>
            <span className="meta">{entry.meta}</span>
            <p>{entry.body}</p>
          </article>
        ))}
      </div>
      <button type="button" className="primary-btn wide" onClick={onClose}>
        Back to the record
      </button>
    </Modal>
  );
}
