import { useEffect, useLayoutEffect, useRef } from "react";
import type { StageFocus } from "../api";
import type {
  ActionId,
  ActionVM,
  AdopterVM,
  AnimalVM,
  GameViewModel,
  LogVM,
} from "../../contracts";
import { useI18n } from "../../i18n/LocaleProvider";
import type { MessageKey } from "../../i18n";
import {
  AnimalAvatar,
  AnimalChip,
  ConditionTag,
  LanguageSwitch,
  Meter,
  SpeciesTag,
  Tag,
  statusTag,
} from "./ui";

export function Header({
  vm,
  onHelp,
  onArchive,
  onNewWeek,
  onEndDay,
}: {
  vm: GameViewModel;
  onHelp: () => void;
  onArchive: () => void;
  onNewWeek: () => void;
  onEndDay: () => void;
}) {
  const { t } = useI18n();
  const headerRef = useRef<HTMLElement | null>(null);
  const dayName = vm.scenario.dayNames[(vm.day - 1) % vm.scenario.dayNames.length];

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const setHeight = () => {
      document.documentElement.style.setProperty(
        "--topbar-h",
        `${Math.round(el.getBoundingClientRect().height)}px`
      );
    };
    setHeight();
    const observer = new ResizeObserver(setHeight);
    observer.observe(el);
    window.addEventListener("resize", setHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", setHeight);
    };
  }, []);

  return (
    <header className="topbar" ref={headerRef}>
      <div className="brand">
        <span className="brand-mark">B</span>
        <span className="brand-text">
          <strong>{t("brand.name")}</strong>
          <small>{t("brand.sub")}</small>
          <small className="brand-day">
            {t("brand.day", { day: dayName, n: vm.day, max: vm.maxDays })}
          </small>
        </span>
      </div>
      <div className="dayline">
        <span className="dayname">{dayName}</span>
        <span className="daycount">
          {t("day.count", { n: vm.day, max: vm.maxDays })}
        </span>
      </div>
      <div className="hud">
        <div className="hud-item">
          <span className="hud-label">{t("hud.budget")}</span>
          <strong className="hud-value">${vm.budget}</strong>
        </div>
        <div className="hud-item hud-morale">
          <span className="hud-label">{t("hud.morale")}</span>
          <div className="hud-morale-row">
            <Meter value={vm.morale} tone={vm.morale < 30 ? "bad" : "good"} />
            <strong className="hud-value">{vm.morale}</strong>
          </div>
        </div>
        <div className="hud-item">
          <span className="hud-label">{t("hud.actions")}</span>
          <strong className="hud-value">
            {vm.actionsLeft}/{vm.actionsMax}
          </strong>
        </div>
        <div className="hud-buttons">
          <button type="button" className="ghost-btn" onClick={onEndDay} disabled={vm.phase !== "day"}>
            {t("hud.endDay")}
          </button>
          <button type="button" className="icon-btn help-btn" onClick={onHelp} title={t("hud.help")}>
            ?
          </button>
          <button type="button" className="icon-btn" onClick={onArchive} title={t("hud.archive")}>
            {t("hud.archive")}
          </button>
          <button type="button" className="icon-btn" onClick={onNewWeek} title={t("hud.newWeek")}>
            {t("hud.newWeekShort")}
          </button>
          <LanguageSwitch />
        </div>
      </div>
    </header>
  );
}

function residentsOf(vm: GameViewModel): AnimalVM[] {
  const map = new Map<string, AnimalVM>();
  for (const k of vm.kennels) if (k.animal) map.set(k.animal.id, k.animal);
  for (const f of vm.fosters) if (f.animal) map.set(f.animal.id, f.animal);
  for (const a of vm.overflow) map.set(a.id, a);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function IntakePanel({
  vm,
  onSelect,
}: {
  vm: GameViewModel;
  onSelect: (id: string) => void;
}) {
  const { t } = useI18n();
  const residents = residentsOf(vm);
  const newcomers = vm.newcomers;
  return (
    <section className="panel panel-intake">
      <div className="panel-head">
        <h2>{t("panel.intake.title")}</h2>
        <span className="panel-count">
          {t("panel.intake.count", { n: newcomers.length })}
        </span>
      </div>
      <div className="panel-body">
        {newcomers.length === 0 && (
          <p className="empty-note">{t("panel.intake.empty")}</p>
        )}
        {newcomers.length > 0 && (
          <p className="panel-hint">{t("panel.intake.hint")}</p>
        )}
        <div className="chip-list">
          {newcomers.map((animal) => (
            <AnimalChip
              key={animal.id}
              animal={animal}
              selected={vm.selected?.id === animal.id}
              onClick={() => onSelect(animal.id)}
            />
          ))}
        </div>
        <details className="residents" open={newcomers.length === 0}>
          <summary>
            {t("panel.intake.allResidents")} <span>{residents.length}</span>
          </summary>
          <div className="chip-list">
            {residents.map((animal) => (
              <AnimalChip
                key={animal.id}
                animal={animal}
                compact
                selected={vm.selected?.id === animal.id}
                onClick={() => onSelect(animal.id)}
              />
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}

function preference(
  adopter: AdopterVM,
  t: (key: MessageKey, params?: Record<string, string | number>) => string
): string[] {
  // The card only carries the two tags that fit beside the name. Breed and
  // colour preferences remain visible in the match dialog.
  return [
    t(`species.${adopter.species}` as MessageKey),
    adopter.age === "any"
      ? t("adopter.anyAgeLower")
      : t(`age.${adopter.age}` as MessageKey).toLowerCase(),
  ];
}

export function AdopterPanel({
  vm,
  onMatch,
}: {
  vm: GameViewModel;
  onMatch: (adopterId: string) => void;
}) {
  const { t } = useI18n();
  return (
    <section className="panel panel-adopters">
      <div className="panel-head">
        <h2>{t("panel.desk.title")}</h2>
        <span className="panel-count">
          {t("panel.desk.count", { n: vm.adopters.length })}
        </span>
      </div>
      <div className="panel-body">
        {vm.adopters.length === 0 && (
          <p className="empty-note">{t("panel.desk.empty")}</p>
        )}
        <div className="adopter-list">
          {vm.adopters.map((adopter) => (
            <article key={adopter.id} className="adopter-card">
              <div className="adopter-main">
                <div className="adopter-name-row">
                  <strong>{adopter.name}</strong>
                  <div className="adopter-prefs">
                    {preference(adopter, t).map((p) => (
                      <Tag key={p} tone="neutral">
                        {p}
                      </Tag>
                    ))}
                  </div>
                </div>
                <p className="adopter-quote">“{adopter.quote}”</p>
              </div>
              <button type="button" className="primary-btn small" onClick={() => onMatch(adopter.id)}>
                {t("match.find")}
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ActionButton({
  action,
  onAction,
}: {
  action: ActionVM;
  onAction: (id: ActionId) => void;
}) {
  const { t } = useI18n();
  const meta =
    action.ap === 0
      ? t("action.meta.free")
      : action.id === "euthanize"
        ? t("action.meta.oneMorale")
        : action.cost > 0
          ? t("action.meta.oneCost", { cost: action.cost })
          : t("action.meta.oneFree");
  return (
    <button
      type="button"
      className={`action-btn${action.disabled ? " is-disabled" : ""}${action.id === "euthanize" ? " is-danger" : ""}`}
      onClick={() => !action.disabled && onAction(action.id)}
      disabled={action.disabled}
      title={action.reason ?? action.hint}
    >
      <span className="action-top">
        <span className="action-label">{action.label}</span>
        <span className="action-meta">{meta}</span>
      </span>
      <span className="action-hint">
        {action.disabled && action.reason ? action.reason : action.hint}
      </span>
    </button>
  );
}

export function DetailPanel({
  vm,
  onAction,
  onFoster,
  onTruth,
  onArchive,
  onGlossary,
}: {
  vm: GameViewModel;
  onAction: (id: ActionId) => void;
  onFoster: () => void;
  onTruth: () => void;
  onArchive: () => void;
  onGlossary: () => void;
}) {
  const { t } = useI18n();
  const a = vm.selected;
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [a?.id]);

  if (!a) {
    return (
      <section className="panel panel-detail">
        <div className="panel-head">
          <h2>{t("panel.detail.title")}</h2>
        </div>
        <div className="panel-body">
          <div className="empty-detail">
            <p className="eyebrow">{t("panel.detail.nothing")}</p>
            <p>{t("panel.detail.empty")}</p>
            <div className="shelter-glance">
              <div>
                <span>{t("panel.detail.kennels")}</span>
                <strong>
                  {vm.kennels.filter((k) => k.animal).length}/{vm.kennels.length}
                </strong>
              </div>
              <div>
                <span>{t("panel.detail.foster")}</span>
                <strong>
                  {vm.fosters.filter((f) => f.animal).length}/{vm.fosters.length}
                </strong>
              </div>
              <div>
                <span>{t("panel.detail.corridor")}</span>
                <strong className={vm.overflow.length > vm.scenario.corridorCapacity ? "bad" : ""}>
                  {vm.overflow.length}/{vm.scenario.corridorCapacity}
                </strong>
              </div>
            </div>
            <button type="button" className="ghost-btn wide" onClick={onArchive}>
              {t("panel.detail.openArchive")}
            </button>
            <button type="button" className="action-glossary-link" onClick={onGlossary}>
              {t("panel.detail.glossary")}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel panel-detail">
      <div className="panel-head">
        <h2>{t("panel.record.title")}</h2>
        <span className="panel-count">{a.caseNo}</span>
      </div>
      <div className="panel-body" ref={bodyRef} key={a.id}>
        <div className="detail-head">
          <AnimalAvatar animal={a} size={54} />
          <div className="detail-title">
            <h3>{a.name}</h3>
            <div className="tag-row">
              <SpeciesTag animal={a} />
              <Tag tone="neutral">{t(`age.${a.age}` as MessageKey)}</Tag>
              <ConditionTag animal={a} />
              {a.breed === "pit" && <Tag tone="info">{t("status.pitType")}</Tag>}
              {statusTag(a, t)}
            </div>
          </div>
        </div>
        <p className="detail-story">{a.story}</p>
        <dl className="detail-facts">
          <div>
            <dt>{t("panel.record.breed")}</dt>
            <dd>{a.breedLabel}</dd>
          </div>
          <div>
            <dt>{t("panel.record.colour")}</dt>
            <dd>{a.colorLabel}</dd>
          </div>
          <div>
            <dt>{t("panel.record.intake")}</dt>
            <dd>{t(`intake.${a.intake}` as MessageKey)}</dd>
          </div>
          <div>
            <dt>{t("panel.record.days")}</dt>
            <dd>{a.daysInShelter}</dd>
          </div>
        </dl>
        <div className="stress-row">
          <span>
            {t("panel.record.stress")}{" "}
            <strong>
              {t(
                a.stress >= 80
                  ? "stress.breaking"
                  : a.stress >= 60
                    ? "stress.stressed"
                    : a.stress >= 40
                      ? "stress.settling"
                      : "stress.calm"
              )}
            </strong>
          </span>
          <Meter value={a.stress} tone={a.stress > 70 ? "bad" : a.stress > 45 ? "info" : "good"} />
        </div>
        {a.condition !== "normal" && (
          <p className="note-line">
            {t("panel.record.condition", {
              condition: t(`condition.${a.condition}` as MessageKey),
            })}
          </p>
        )}
        {a.bioDays > 0 && (
          <p className="note-line good">
            {t(a.bioDays === 1 ? "panel.record.bio.one" : "panel.record.bio.other", {
              n: a.bioDays,
            })}
          </p>
        )}

        <div className="action-grid">
          {vm.actions.map((action) => (
            <ActionButton
              key={action.id}
              action={action}
              onAction={(id) => (id === "foster" ? onFoster() : onAction(id))}
            />
          ))}
        </div>
        {vm.actionsLeft === 0 && (
          <p className="note-line">{t("panel.record.noActions")}</p>
        )}

        <div className="record-links">
          <button type="button" className="case-link" onClick={onTruth}>
            {t(a.similar === 1 ? "panel.record.case.one" : "panel.record.case.other", {
              caseNo: a.caseNo,
              n: a.similar,
            })}
          </button>
          <button type="button" className="action-glossary-link" onClick={onGlossary}>
            {t("panel.record.glossary")}
          </button>
        </div>
      </div>
    </section>
  );
}

export function LogPanel({ vm }: { vm: GameViewModel }) {
  const { t } = useI18n();
  return (
    <section className="panel panel-log">
      <div className="panel-head">
        <h2>{t("panel.log.title")}</h2>
        <span className="panel-count">{vm.log.length}</span>
      </div>
      <div className="panel-body">
        <ul className="log-list">
          {[...vm.log].reverse().map((entry: LogVM) => (
            <li key={entry.id} className={`log-${entry.tone}`}>
              <span className="log-day">{entry.day}</span>
              <span>{entry.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const MEMOS: MessageKey[] = ["memo.1", "memo.2", "memo.3", "memo.4", "memo.5", "memo.6", "memo.7"];

export function MemoPanel({ vm }: { vm: GameViewModel }) {
  const { t } = useI18n();
  const memo = MEMOS[Math.min(MEMOS.length - 1, vm.day - 1)];
  return (
    <section className="panel panel-memo">
      <div className="panel-head">
        <h2>{t("panel.memo.title")}</h2>
        <span className="panel-count">R. Okonkwo</span>
      </div>
      <div className="panel-body">
        <p className="memo-quote">“{t(memo)}”</p>
        <p className="memo-sign">{t("panel.memo.sign")}</p>
      </div>
    </section>
  );
}

export function WeekStrip({ vm }: { vm: GameViewModel }) {
  const { t } = useI18n();
  return (
    <section className="week-strip">
      <div className="week-strip-head">
        <h2>{t("week.title")}</h2>
        <span>
          {vm.day} / {vm.maxDays}
        </span>
      </div>
      <ol className="week-days">
        {vm.scenario.dayNames.map((name, i) => {
          const day = i + 1;
          const summary = vm.history.find((h) => h.day === day);
          const isToday = day === vm.day && vm.phase !== "report";
          const moved = summary ? summary.adopted + summary.transferred + summary.rto : 0;
          return (
            <li
              key={name}
              className={`${isToday ? "is-today" : ""}${summary ? " is-done" : ""}${day > vm.day ? " is-future" : ""}`}
            >
              <span className="week-day-name">
                {vm.scenario.dayNamesShort[i] ?? name.slice(0, 3)}
              </span>
              <span className="week-day-dot">{summary ? moved : isToday ? "·" : ""}</span>
              <span className="week-day-sub">
                {summary ? t("week.in", { n: summary.intakes }) : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="week-totals">
        <div>
          <span>{t("week.movedOut")}</span>
          <strong>{vm.totals.movedOut}</strong>
        </div>
        <div>
          <span>{t("week.euthanised")}</span>
          <strong>{vm.totals.euthanized}</strong>
        </div>
        <div>
          <span>{t("week.welfare")}</span>
          <strong>{vm.totals.welfare}</strong>
        </div>
      </div>
      <p className="week-note">{t("week.note")}</p>
    </section>
  );
}

const STAGE_VIEWS: Array<{ id: StageFocus; label: MessageKey }> = [
  { id: "all", label: "stage.camera.all" },
  { id: "dog", label: "stage.camera.dog" },
  { id: "cat", label: "stage.camera.cat" },
  { id: "small", label: "stage.camera.small" },
];

export function MobileStageBar({
  vm,
  focus,
  onFocus,
}: {
  vm: GameViewModel;
  focus: StageFocus;
  onFocus: (focus: StageFocus) => void;
}) {
  const { t } = useI18n();
  const occupied = vm.kennels.filter((k) => k.animal).length;
  const fosters = vm.fosters.filter((f) => f.animal).length;
  return (
    <div className="mobile-stage-bar">
      <div className="stage-camera" role="group" aria-label={t("stage.view")}>
        {STAGE_VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            className={focus === view.id ? "is-active" : ""}
            onClick={() => onFocus(view.id)}
            aria-pressed={focus === view.id}
          >
            {t(view.label)}
          </button>
        ))}
      </div>
      <div className="mobile-stage-counts">
        <span>
          <strong>
            {occupied}/{vm.kennels.length}
          </strong>
          <em>{t("stage.kennels")}</em>
        </span>
        <span>
          <strong>
            {fosters}/{vm.fosters.length}
          </strong>
          <em>{t("stage.foster")}</em>
        </span>
        <span className={vm.overflow.length > vm.scenario.corridorCapacity ? "bad" : ""}>
          <strong>
            {vm.overflow.length}/{vm.scenario.corridorCapacity}
          </strong>
          <em>{t("stage.corridor")}</em>
        </span>
        <span>
          <strong>{vm.morale}</strong>
          <em>{t("stage.morale")}</em>
        </span>
      </div>
    </div>
  );
}

export function StageFooter({ vm }: { vm: GameViewModel }) {
  const occupied = vm.kennels.filter((k) => k.animal).length;
  const fosters = vm.fosters.filter((f) => f.animal).length;
  const { t } = useI18n();
  const density = vm.kennels.length ? Math.round((occupied / vm.kennels.length) * 100) : 0;
  return (
    <div className="stage-footer">
      <span>
        {t("stageFooter.full", {
          occupied,
          total: vm.kennels.length,
          density,
        })}
      </span>
      <span>
        {t("stageFooter.foster", {
          fosters,
          total: vm.fosters.length,
        })}
      </span>
      <span className={vm.overflow.length > vm.scenario.corridorCapacity ? "bad" : ""}>
        {t("stageFooter.corridor", {
          n: vm.overflow.length,
          cap: vm.scenario.corridorCapacity,
        })}
      </span>
      <span className={vm.morale < 30 ? "bad" : ""}>
        {t("stageFooter.morale", { n: vm.morale })}
      </span>
      <span className="stage-hint">{t("stage.hint")}</span>
    </div>
  );
}
