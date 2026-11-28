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
import { useI18n } from "../../i18n/LocaleProvider";
import type { MessageKey } from "../../i18n";
import { initials } from "../theme";
import {
  AnimalAvatar,
  FosterChip,
  LanguageSwitch,
  Meter,
  Modal,
  Tag,
} from "./ui";

export function IntroModal({
  open,
  vm,
  onClose,
}: {
  open: boolean;
  vm: GameViewModel;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal open={open} className="modal-intro" labelledBy="intro-title">
      <div className="intro-topline">
        <p className="eyebrow">{t("intro.eyebrow")}</p>
        <div className="intro-stamp">{t("intro.stamp")}</div>
      </div>
      <h1 id="intro-title">{t("intro.title")}</h1>
      <p className="intro-sub">{t("intro.sub")}</p>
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
      <div className="modal-lang">
        <LanguageSwitch />
      </div>
      <button type="button" className="primary-btn wide" onClick={onClose}>
        {t("intro.begin")}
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
  const { t } = useI18n();
  return (
    <Modal open={open} onClose={onClose} className="modal-help" labelledBy="help-title">
      <p className="eyebrow">{t("help.eyebrow")}</p>
      <h2 id="help-title">{t("help.title")}</h2>
      <div className="help-grid">
        <div>
          <span className="help-num">01</span>
          <strong>{t("help.step1.title")}</strong>
          <p>{t("help.step1.body")}</p>
        </div>
        <div>
          <span className="help-num">02</span>
          <strong>{t("help.step2.title")}</strong>
          <p>{t("help.step2.body")}</p>
        </div>
        <div>
          <span className="help-num">03</span>
          <strong>{t("help.step3.title")}</strong>
          <p>{t("help.step3.body")}</p>
        </div>
        <div>
          <span className="help-num">04</span>
          <strong>{t("help.step4.title")}</strong>
          <p>{t("help.step4.body")}</p>
        </div>
      </div>
      <p className="fine">{vm.scenario.contentWarning}</p>
      <div className="modal-lang">
        <LanguageSwitch />
      </div>
      <button type="button" className="primary-btn wide" onClick={onClose}>
        {t("help.back")}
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
  const { t } = useI18n();
  const report = vm.report;
  return (
    <Modal open={!!report} className="modal-report" labelledBy="report-title">
      {report && (
        <article className="newspaper">
          <div className="masthead">{t("night.masthead")}</div>
          <div className="dateline">
            <span>{vm.scenario.dayNames[(report.day - 1) % vm.scenario.dayNames.length]}</span>
            <span>{t("night.dateline", { n: report.day })}</span>
            <span>{t("night.price")}</span>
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
              <span>{t("night.fromArchive")}</span>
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
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const report = vm.finalReport;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawReportPoster(ctx, vm, t);
  }, [vm, t]);

  return (
    <>
      <canvas
        ref={canvasRef}
        width={POSTER_WIDTH}
        height={POSTER_HEIGHT}
        className="report-poster"
        style={{ aspectRatio: `${POSTER_WIDTH} / ${POSTER_HEIGHT}` }}
        aria-label={t("poster.aria")}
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
  const { t } = useI18n();
  const report = vm.finalReport;
  if (!report) return null;
  const [source, window, records, matched, method] = report.sources;

  return (
    <section className="report-sources" aria-labelledby="report-sources-title">
      <h3 id="report-sources-title">{t("final.sourcesTitle")}</h3>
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
  const { t } = useI18n();
  const report = vm.finalReport;
  const [sharing, setSharing] = useState(false);
  if (!report) return null;

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await shareFrontPage(vm, t);
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="final-actions">
      <button type="button" className="primary-btn" onClick={onShare} disabled={sharing}>
        {sharing ? t("final.preparing") : t("final.save")}
      </button>
      <button type="button" className="ghost-btn" onClick={onArchive}>
        {t("final.openArchive")}
      </button>
      <a className="ghost-btn" href={report.cta.url} target="_blank" rel="noreferrer">
        {report.cta.label}
      </a>
      <button type="button" className="ghost-btn" onClick={onNewWeek}>
        {t("final.playAnother")}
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
  const { t } = useI18n();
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
            <div className="masthead">{t("final.masthead")}</div>
            <div className="dateline">
              <span>{t("final.sunday")}</span>
              <span>{t("final.day", { max: vm.maxDays })}</span>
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
                <h3>{t("final.compareTitle")}</h3>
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
            <p className="fine">{t("final.fine")}</p>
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
  const { t, locale } = useI18n();
  const stats = vm.archive.stats;
  const numeric = (value: string) => Number.parseFloat(value.replace("%", "")) || 0;
  const number = (value: number) =>
    new Intl.NumberFormat(locale === "zh-HK" ? "zh-HK" : "en").format(value);
  return (
    <Modal open={open} onClose={onClose} className="modal-archive" labelledBy="archive-title">
      <p className="eyebrow">{t("archive.eyebrow")}</p>
      <h2 id="archive-title">{t("archive.title")}</h2>
      <p className="archive-lead">{t("archive.lead")}</p>

      <div className="archive-bars">
        <div>
          <span>{t("archive.dogAdoption")}</span>
          <div className="bar">
            <i style={{ width: `${numeric(stats.dogAdoption)}%` }} />
          </div>
          <strong>{stats.dogAdoption}</strong>
        </div>
        <div>
          <span>{t("archive.catAdoption")}</span>
          <div className="bar">
            <i style={{ width: `${numeric(stats.catAdoption)}%` }} />
          </div>
          <strong>{stats.catAdoption}</strong>
        </div>
        <div>
          <span>{t("archive.pitType")}</span>
          <div className="bar">
            <i style={{ width: `${numeric(stats.pitAdoption)}%` }} />
          </div>
          <strong>{stats.pitAdoption}</strong>
        </div>
      </div>

      <div className="archive-grid">
        {vm.archive.stats && (
          <>
            <div><span>{t("archive.dogLos")}</span><strong>{t("report.final.dayCount.other", { n: stats.dogLos })}</strong></div>
            <div><span>{t("archive.catLos")}</span><strong>{t("report.final.dayCount.other", { n: stats.catLos })}</strong></div>
            <div><span>{t("archive.pitLos")}</span><strong>{t("report.final.dayCount.other", { n: stats.pitLos })}</strong></div>
            <div><span>{t("archive.blackCat")}</span><strong>{stats.blackCatAdoption}</strong></div>
            <div><span>{t("archive.otherCat")}</span><strong>{stats.otherCatAdoption}</strong></div>
            <div><span>{t("archive.surrender")}</span><strong>{stats.surrenderAdoption}</strong></div>
            <div><span>{t("archive.stray")}</span><strong>{stats.strayAdoption}</strong></div>
            <div><span>{t("archive.neonatal")}</span><strong>{stats.neonatalTransfer}</strong></div>
            <div><span>{t("archive.dailyMedian")}</span><strong>{stats.dailyMedian}</strong></div>
            <div><span>{t("archive.dailyP90")}</span><strong>{stats.dailyP90}</strong></div>
          </>
        )}
      </div>

      <div className="archive-method">
        <h3>{t("final.method")}</h3>
        <p>
          {t("archive.methodText", {
            source: vm.archive.meta.source,
            window: vm.archive.meta.window,
            rows: number(vm.archive.meta.intakeRows),
            matched: number(vm.archive.meta.matched),
            pct: Math.round(vm.archive.meta.matchRate * 100),
          })}
        </p>
        <p>
          <a href={vm.archive.meta.sourceUrl} target="_blank" rel="noreferrer">
            {t("final.openSource")}
          </a>
        </p>
        <p className="fine">{vm.archive.meta.note}</p>
      </div>

      <button type="button" className="primary-btn wide" onClick={onClose}>
        {t("archive.back")}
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

function matchLabel(
  preview: MatchPreview,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
): string {
  if (preview.label === "strong") return t("match.strong");
  if (preview.label === "possible") return t("match.possible");
  return t("match.long");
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
  const { t } = useI18n();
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
              <p className="eyebrow">{t("panel.desk.title")}</p>
              <h2 id="match-title">{adopter.name}</h2>
              <p className="adopter-quote">“{adopter.quote}”</p>
            </div>
          </div>
          <div className="adopter-prefs">
            <Tag tone="neutral">{t(`species.${adopter.species}` as MessageKey)}</Tag>
            <Tag tone="neutral">
              {adopter.age === "any"
                ? t("adopter.anyAge")
                : t(`age.${adopter.age}` as MessageKey)}
            </Tag>
            {adopter.breed !== "any" && (
              <Tag tone="neutral">{t(`breed.${adopter.breed}` as MessageKey)}</Tag>
            )}
            {adopter.color === "black" && <Tag tone="neutral">{t("adopter.blackCoat")}</Tag>}
          </div>

          {result ? (
            <div className={`match-result ${result.success ? "is-good" : "is-bad"}`}>
              <AnimalAvatar animal={result.animal} size={46} />
              <div className="match-result-copy">
                <h3>
                  {result.success ? t("match.result.success") : t("match.result.fail")}
                </h3>
                <p>{result.text}</p>
              </div>
              <button type="button" className="primary-btn match-continue" onClick={onClose}>
                {t("match.continue")}
              </button>
            </div>
          ) : (
            <>
              <p className="match-note">{t("match.note")}</p>
              <div className="match-list">
                {options.length === 0 && (
                  <p className="empty-note">
                    {t("match.none", {
                      species: t(`species.${adopter.species}` as MessageKey).toLowerCase(),
                    })}
                  </p>
                )}
                {options.map(({ animal, preview }) => (
                  <article key={animal.id} className="match-row">
                    <AnimalAvatar animal={animal} size={38} />
                    <div className="match-main">
                      <strong>{animal.name}</strong>
                      <span>
                        {t(`age.${animal.age}` as MessageKey)} · {animal.breedLabel} ·{" "}
                        {animal.daysInShelter}d
                      </span>
                      <div className="match-meter">
                        <Meter
                          value={preview.score * 100}
                          tone={preview.label === "strong" ? "good" : preview.label === "possible" ? "info" : "bad"}
                        />
                        <em>{matchLabel(preview, t)}</em>
                      </div>
                      <ul>
                        {preview.reasons.slice(0, 3).map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                    <button type="button" className="ghost-btn small" onClick={() => introduce(animal)}>
                      {t("match.introduce")}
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
  const { t } = useI18n();
  return (
    <Modal open={open && !!animal} onClose={onClose} className="modal-foster" labelledBy="foster-title">
      {animal && (
        <>
          <p className="eyebrow">{t("foster.title")}</p>
          <h2 id="foster-title">{t("foster.prompt", { name: animal.name })}</h2>
          <p className="match-note">{t("foster.note")}</p>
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
                    ? t("foster.alreadyWith", { name: f.animal.name })
                    : f.compatible
                      ? t("foster.open")
                      : f.kind === "bottle"
                        ? t("foster.bottleOnly")
                        : f.kind === "dog"
                          ? t("foster.dogsOnly")
                          : t("foster.catsSeniors")}
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="ghost-btn wide" onClick={onClose}>
            {t("foster.cancel")}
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
  const { t } = useI18n();
  return (
    <Modal open={open} onClose={onClose} className="modal-confirm" labelledBy="confirm-title">
      <p className="eyebrow">{t("confirm.eyebrow")}</p>
      <h2 id="confirm-title">{title}</h2>
      <p className="match-note">{body}</p>
      <div className="confirm-actions">
        <button type="button" className="ghost-btn" onClick={onClose}>
          {t("confirm.cancel")}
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
  const { t } = useI18n();
  return (
    <Modal open={open && !!animal} onClose={onClose} className="modal-truth" labelledBy="truth-title">
      {animal && (
        <>
          <p className="eyebrow">{t("truth.eyebrow", { caseNo: animal.caseNo })}</p>
          <h2 id="truth-title">{t("truth.title")}</h2>
          <div className="truth-body">
            <AnimalAvatar animal={animal} size={54} />
            <p>{t("truth.body", { name: animal.name, n: animal.similar })}</p>
          </div>
          <div className="confirm-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              {t("truth.back")}
            </button>
            <button type="button" className="primary-btn" onClick={onArchive}>
              {t("truth.archive")}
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

const ACTION_GLOSSARY: Array<"floor" | "foster" | "medical" | "transfer" | "bio" | "euthanize"> = [
  "floor",
  "foster",
  "medical",
  "transfer",
  "bio",
  "euthanize",
];

export function ActionsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal open={open} onClose={onClose} className="modal-actions" labelledBy="actions-title">
      <p className="eyebrow">{t("actions.eyebrow")}</p>
      <h2 id="actions-title">{t("actions.title")}</h2>
      <p className="match-note">{t("actions.note")}</p>
      <div className="action-glossary">
        {ACTION_GLOSSARY.map((entry) => (
          <article key={entry}>
            <h3>{t(`glossary.${entry}.title` as MessageKey)}</h3>
            <span className="meta">{t(`glossary.${entry}.meta` as MessageKey)}</span>
            <p>{t(`glossary.${entry}.body` as MessageKey)}</p>
          </article>
        ))}
      </div>
      <button type="button" className="primary-btn wide" onClick={onClose}>
        {t("actions.back")}
      </button>
    </Modal>
  );
}
