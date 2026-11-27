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
import {
  AGE_LABEL,
  CONDITION_LABEL,
  INTAKE_LABEL,
  SPECIES_LABEL,
  stressWord,
} from "../theme";
import {
  AnimalAvatar,
  AnimalChip,
  ConditionTag,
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
          <strong>BELLWETHER</strong>
          <small>North Wing · Est. 1974</small>
          <small className="brand-day">
            {dayName} · Day {vm.day}/{vm.maxDays}
          </small>
        </span>
      </div>
      <div className="dayline">
        <span className="dayname">{dayName}</span>
        <span className="daycount">
          Day {vm.day} of {vm.maxDays}
        </span>
      </div>
      <div className="hud">
        <div className="hud-item">
          <span className="hud-label">Budget</span>
          <strong className="hud-value">${vm.budget}</strong>
        </div>
        <div className="hud-item hud-morale">
          <span className="hud-label">Morale</span>
          <div className="hud-morale-row">
            <Meter value={vm.morale} tone={vm.morale < 30 ? "bad" : "good"} />
            <strong className="hud-value">{vm.morale}</strong>
          </div>
        </div>
        <div className="hud-item">
          <span className="hud-label">Actions</span>
          <strong className="hud-value">
            {vm.actionsLeft}/{vm.actionsMax}
          </strong>
        </div>
        <div className="hud-buttons">
          <button type="button" className="ghost-btn" onClick={onEndDay} disabled={vm.phase !== "day"}>
            End day
          </button>
          <button type="button" className="icon-btn" onClick={onHelp} title="How to play">
            ?
          </button>
          <button type="button" className="icon-btn" onClick={onArchive} title="The archive">
            Archive
          </button>
          <button type="button" className="icon-btn" onClick={onNewWeek} title="Start a new week">
            New week
          </button>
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
  const residents = residentsOf(vm);
  const newcomers = vm.newcomers;
  return (
    <section className="panel panel-intake">
      <div className="panel-head">
        <h2>Intake</h2>
        <span className="panel-count">{newcomers.length} new today</span>
      </div>
      <div className="panel-body">
        {newcomers.length === 0 && (
          <p className="empty-note">No new animals yet today. The corridor is quiet.</p>
        )}
        {newcomers.length > 0 && (
          <p className="panel-hint">
            New arrivals are placed automatically. You do not need to use an action on every
            animal.
          </p>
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
            All residents <span>{residents.length}</span>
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

function preference(adopter: AdopterVM): string[] {
  // The card only carries the two tags that fit beside the name. Breed and
  // colour preferences remain visible in the match dialog.
  return [
    SPECIES_LABEL[adopter.species],
    adopter.age === "any" ? "any age" : AGE_LABEL[adopter.age].toLowerCase(),
  ];
}

export function AdopterPanel({
  vm,
  onMatch,
}: {
  vm: GameViewModel;
  onMatch: (adopterId: string) => void;
}) {
  return (
    <section className="panel panel-adopters">
      <div className="panel-head">
        <h2>At the desk</h2>
        <span className="panel-count">{vm.adopters.length} waiting</span>
      </div>
      <div className="panel-body">
        {vm.adopters.length === 0 && (
          <p className="empty-note">No adopters right now. The front room is still.</p>
        )}
        <div className="adopter-list">
          {vm.adopters.map((adopter) => (
            <article key={adopter.id} className="adopter-card">
              <div className="adopter-main">
                <div className="adopter-name-row">
                  <strong>{adopter.name}</strong>
                  <div className="adopter-prefs">
                    {preference(adopter).map((p) => (
                      <Tag key={p} tone="neutral">
                        {p}
                      </Tag>
                    ))}
                  </div>
                </div>
                <p className="adopter-quote">“{adopter.quote}”</p>
              </div>
              <button type="button" className="primary-btn small" onClick={() => onMatch(adopter.id)}>
                Find a match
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
        <span className="action-meta">
          {action.cost > 0 ? `$${action.cost}` : "free"}
          {action.ap > 0 ? ` · ${action.ap} AP` : ""}
        </span>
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
  const a = vm.selected;
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [a?.id]);

  if (!a) {
    return (
      <section className="panel panel-detail">
        <div className="panel-head">
          <h2>The floor</h2>
        </div>
        <div className="panel-body">
          <div className="empty-detail">
            <p className="eyebrow">Nothing selected</p>
            <p>
              Tap an animal on the floor plan, or pick one from the intake list. The panel will
              show its record and what you can do today.
            </p>
            <div className="shelter-glance">
              <div>
                <span>Kennels</span>
                <strong>
                  {vm.kennels.filter((k) => k.animal).length}/{vm.kennels.length}
                </strong>
              </div>
              <div>
                <span>Foster</span>
                <strong>
                  {vm.fosters.filter((f) => f.animal).length}/{vm.fosters.length}
                </strong>
              </div>
              <div>
                <span>Corridor</span>
                <strong className={vm.overflow.length > vm.scenario.corridorCapacity ? "bad" : ""}>
                  {vm.overflow.length}/{vm.scenario.corridorCapacity}
                </strong>
              </div>
            </div>
            <button type="button" className="ghost-btn wide" onClick={onArchive}>
              Open the archive
            </button>
            <button type="button" className="action-glossary-link" onClick={onGlossary}>
              What do the actions do?
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel panel-detail">
      <div className="panel-head">
        <h2>Record</h2>
        <span className="panel-count">{a.caseNo}</span>
      </div>
      <div className="panel-body" ref={bodyRef} key={a.id}>
        <div className="detail-head">
          <AnimalAvatar animal={a} size={54} />
          <div className="detail-title">
            <h3>{a.name}</h3>
            <div className="tag-row">
              <SpeciesTag animal={a} />
              <Tag tone="neutral">{AGE_LABEL[a.age]}</Tag>
              <ConditionTag animal={a} />
              {a.breed === "pit" && <Tag tone="info">PIT-TYPE</Tag>}
              {statusTag(a)}
            </div>
          </div>
        </div>
        <p className="detail-story">{a.story}</p>
        <dl className="detail-facts">
          <div>
            <dt>Breed</dt>
            <dd>{a.breedLabel}</dd>
          </div>
          <div>
            <dt>Colour</dt>
            <dd>{a.colorLabel}</dd>
          </div>
          <div>
            <dt>Intake</dt>
            <dd>{INTAKE_LABEL[a.intake]}</dd>
          </div>
          <div>
            <dt>Days here</dt>
            <dd>{a.daysInShelter}</dd>
          </div>
        </dl>
        <div className="stress-row">
          <span>
            Stress <strong>{stressWord(a.stress)}</strong>
          </span>
          <Meter value={a.stress} tone={a.stress > 70 ? "bad" : a.stress > 45 ? "info" : "good"} />
        </div>
        {a.condition !== "normal" && (
          <p className="note-line">Condition: {CONDITION_LABEL[a.condition]}. A clinic visit may help.</p>
        )}
        {a.bioDays > 0 && <p className="note-line good">Fresh bio and photos for {a.bioDays} more day(s).</p>}

        <div className="action-grid">
          {vm.actions.map((action) => (
            <ActionButton
              key={action.id}
              action={action}
              onAction={(id) => (id === "foster" ? onFoster() : onAction(id))}
            />
          ))}
        </div>
        {vm.actionsLeft === 0 && <p className="note-line">No staff actions left today. End the day, or keep talking to adopters.</p>}

        <div className="record-links">
          <button type="button" className="case-link" onClick={onTruth}>
            Case {a.caseNo} · {a.similar} similar {a.similar === 1 ? "record" : "records"}
          </button>
          <button type="button" className="action-glossary-link" onClick={onGlossary}>
            What do these actions do?
          </button>
        </div>
      </div>
    </section>
  );
}

export function LogPanel({ vm }: { vm: GameViewModel }) {
  return (
    <section className="panel panel-log">
      <div className="panel-head">
        <h2>Notebook</h2>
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

const MEMOS = [
  "The Ledger wants a number by Sunday. Keep the corridor clear and the front room honest.",
  "The bottle-feeder is worth more than the kennel. Remember that when the kittens come.",
  "A bad match costs a day. A good one frees a kennel for a week.",
  "The council asked how many animals we moved. I told them to read the report.",
  "If the pit-type dogs are still here on Friday, we call the partner. Not before.",
  "One more day. Then the Ledger runs the front page.",
  "Write it down. All of it.",
];

export function MemoPanel({ vm }: { vm: GameViewModel }) {
  const memo = MEMOS[Math.min(MEMOS.length - 1, vm.day - 1)];
  return (
    <section className="panel panel-memo">
      <div className="panel-head">
        <h2>Memo</h2>
        <span className="panel-count">R. Okonkwo</span>
      </div>
      <div className="panel-body">
        <p className="memo-quote">“{memo}”</p>
        <p className="memo-sign">— shelter manager, north wing</p>
      </div>
    </section>
  );
}

export function WeekStrip({ vm }: { vm: GameViewModel }) {
  return (
    <section className="week-strip">
      <div className="week-strip-head">
        <h2>This week</h2>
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
              <span className="week-day-name">{name.slice(0, 3)}</span>
              <span className="week-day-dot">{summary ? moved : isToday ? "·" : ""}</span>
              <span className="week-day-sub">{summary ? `${summary.intakes} in` : ""}</span>
            </li>
          );
        })}
      </ol>
      <div className="week-totals">
        <div>
          <span>Moved out</span>
          <strong>{vm.totals.movedOut}</strong>
        </div>
        <div>
          <span>Euthanised</span>
          <strong>{vm.totals.euthanized}</strong>
        </div>
        <div>
          <span>Welfare</span>
          <strong>{vm.totals.welfare}</strong>
        </div>
      </div>
      <p className="week-note">
        The Ledger runs the front page on Sunday. Until then, the notebook is the record.
      </p>
    </section>
  );
}

const STAGE_VIEWS: Array<{ id: StageFocus; label: string }> = [
  { id: "all", label: "All" },
  { id: "dog", label: "Dogs" },
  { id: "cat", label: "Cats" },
  { id: "small", label: "Small" },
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
  const occupied = vm.kennels.filter((k) => k.animal).length;
  const fosters = vm.fosters.filter((f) => f.animal).length;
  return (
    <div className="mobile-stage-bar">
      <div className="stage-camera" role="group" aria-label="Stage view">
        {STAGE_VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            className={focus === view.id ? "is-active" : ""}
            onClick={() => onFocus(view.id)}
            aria-pressed={focus === view.id}
          >
            {view.label}
          </button>
        ))}
      </div>
      <div className="mobile-stage-counts">
        <span>
          <strong>
            {occupied}/{vm.kennels.length}
          </strong>
          <em>kennels</em>
        </span>
        <span>
          <strong>
            {fosters}/{vm.fosters.length}
          </strong>
          <em>foster</em>
        </span>
        <span className={vm.overflow.length > vm.scenario.corridorCapacity ? "bad" : ""}>
          <strong>
            {vm.overflow.length}/{vm.scenario.corridorCapacity}
          </strong>
          <em>corridor</em>
        </span>
        <span>
          <strong>{vm.morale}</strong>
          <em>morale</em>
        </span>
      </div>
    </div>
  );
}

export function StageFooter({ vm }: { vm: GameViewModel }) {
  const occupied = vm.kennels.filter((k) => k.animal).length;
  const fosters = vm.fosters.filter((f) => f.animal).length;
  const density = vm.kennels.length ? Math.round((occupied / vm.kennels.length) * 100) : 0;
  return (
    <div className="stage-footer">
      <span>
        <strong>{occupied}</strong>/{vm.kennels.length} kennels · {density}% full
      </span>
      <span>
        <strong>{fosters}</strong>/{vm.fosters.length} foster homes
      </span>
      <span className={vm.overflow.length > vm.scenario.corridorCapacity ? "bad" : ""}>
        <strong>{vm.overflow.length}</strong>/{vm.scenario.corridorCapacity} in the corridor
      </span>
      <span className={vm.morale < 30 ? "bad" : ""}>
        <strong>{vm.morale}</strong> morale
      </span>
      <span className="stage-hint">Tap an animal to open its record.</span>
    </div>
  );
}
