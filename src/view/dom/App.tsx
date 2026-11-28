import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ActionId, GameViewModel } from "../../contracts";
import type { GameApi, StageFocus, ViewStore } from "../api";
import { useI18n } from "../../i18n/LocaleProvider";
import { Stage } from "./Stage";
import {
  AdopterPanel,
  DetailPanel,
  Header,
  IntakePanel,
  LogPanel,
  MemoPanel,
  MobileStageBar,
  StageFooter,
  WeekStrip,
} from "./panels";
import {
  ActionsModal,
  ArchiveModal,
  ConfirmModal,
  FinalReportModal,
  FosterModal,
  HelpModal,
  IntroModal,
  MatchModal,
  NightReportModal,
  TruthModal,
} from "./modals";

type MobileTab = "intake" | "desk" | "care" | "log";

const INTRO_KEY = "bellwether.intro.v1";

export function App({ store, api }: { store: ViewStore; api: GameApi }) {
  const vm = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const { t } = useI18n();
  const [introOpen, setIntroOpen] = useState(() => {
    try {
      return !window.localStorage.getItem(INTRO_KEY);
    } catch {
      return true;
    }
  });
  const [helpOpen, setHelpOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [matchAdopter, setMatchAdopter] = useState<string | null>(null);
  const [fosterOpen, setFosterOpen] = useState(false);
  const [truthOpen, setTruthOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [confirmEuth, setConfirmEuth] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>("intake");
  const [stageFocus, setStageFocus] = useState<StageFocus>(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 760px)").matches ? "dog" : "all"
  );
  const isPhone = useMedia("(max-width: 760px)");
  const stageColumnRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!vm.selected) return;
    setMobileTab("care");
  }, [vm.selected?.id]);

  useEffect(() => {
    // A new run must not inherit any transient UI from the previous week.
    setMatchAdopter(null);
    setFosterOpen(false);
    setTruthOpen(false);
    setGlossaryOpen(false);
    setConfirmEuth(false);
    setConfirmEnd(false);
    setConfirmNew(false);
    setMobileTab("intake");

    // The old page may have been scrolled near the bottom. Wait for the new
    // stage height and layout to settle before restoring the page to the top.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
        for (const selector of [".panel-intake .panel-body", ".panel-log .panel-body"]) {
          const body = document.querySelector(selector) as HTMLElement | null;
          if (body) body.scrollTop = 0;
        }
      });
    });

    return () => {
      cancelAnimationFrame(outer);
      if (inner) cancelAnimationFrame(inner);
    };
  }, [vm.runId]);

  useEffect(() => {
    if (!isPhone || mobileTab !== "care" || !vm.selected) return;
    const panel = document.querySelector(".panel-detail") as HTMLElement | null;
    if (!panel) return;
    panel.scrollTop = 0;
    panel.scrollIntoView({ block: "start", behavior: "auto" });
  }, [mobileTab, vm.selected?.id, isPhone]);

  useEffect(() => {
    if (!isPhone) {
      setStageFocus("all");
      return;
    }
    setStageFocus((current) => (current === "all" ? "dog" : current));
  }, [isPhone]);

  useEffect(() => {
    if (!isPhone || !vm.selected) return;
    if (vm.selected.status === "foster" || vm.selected.status === "overflow") {
      setStageFocus("all");
      return;
    }
    if (vm.selected.species === "dog") setStageFocus("dog");
    else if (vm.selected.species === "cat") setStageFocus("cat");
    else setStageFocus("small");
  }, [vm.selected?.id, isPhone]);

  useEffect(() => {
    if (!isPhone) return;
    // The app shell remounts on a new run, so re-observe the new stage element
    // and re-measure --stage-h instead of leaving the previous value behind.
    const el = stageColumnRef.current;
    if (!el) return;
    const setHeight = () => {
      const height = Math.round(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--stage-h", `${height}px`);
    };
    setHeight();
    const observer = new ResizeObserver(setHeight);
    observer.observe(el);
    window.addEventListener("resize", setHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", setHeight);
    };
  }, [isPhone, vm.runId]);

  useEffect(() => {
    if (vm.phase === "report") {
      setMatchAdopter(null);
      setFosterOpen(false);
      setTruthOpen(false);
      setConfirmEuth(false);
      setConfirmEnd(false);
    }
  }, [vm.phase]);

  const select = (id: string) => api.dispatch({ type: "select", id });

  const selectTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (isPhone) {
      requestAnimationFrame(() => requestAnimationFrame(() => scrollToPanel(tab)));
    }
  };

  const scrollToPanel = (tab: MobileTab) => {
    const panelName = tab === "desk" ? "adopters" : tab;
    const panel = document.querySelector(`.panel-${panelName}`) as HTMLElement | null;
    if (!panel) return;
    // The CSS scroll-margin-top accounts for the fixed stage + topbar.
    panel.scrollIntoView({ block: "start", behavior: "auto" });
  };

  const handleAction = (id: ActionId) => {
    if (!vm.selected) return;
    if (id === "foster") {
      setFosterOpen(true);
      return;
    }
    if (id === "euthanize") {
      setConfirmEuth(true);
      return;
    }
    if (id === "floor") api.dispatch({ type: "placeFloor", id: vm.selected.id });
    if (id === "medical") api.dispatch({ type: "medical", id: vm.selected.id });
    if (id === "transfer") api.dispatch({ type: "transfer", id: vm.selected.id });
    if (id === "bio") api.dispatch({ type: "refreshBio", id: vm.selected.id });
  };

  const endDay = () => {
    if (vm.actionsLeft > 0 || vm.adopters.length > 0) {
      setConfirmEnd(true);
    } else {
      api.dispatch({ type: "endDay" });
    }
  };

  const beginWeek = () => {
    try {
      window.localStorage.setItem(INTRO_KEY, "1");
    } catch {
      /* ignore */
    }
    setIntroOpen(false);
  };

  const newWeek = () => {
    api.newGame();
    setMobileTab("intake");
  };

  return (
    // A new run must not inherit Notebook or Memo DOM from the previous week.
    <div className="app" key={vm.runId}>
      <div className="sr-only" aria-live="polite">
        {vm.log[vm.log.length - 1]?.text ?? ""}
      </div>
      <Header
        vm={vm}
        onHelp={() => setHelpOpen(true)}
        onArchive={() => setArchiveOpen(true)}
        onNewWeek={() => setConfirmNew(true)}
        onEndDay={endDay}
      />

      <main className="layout" data-tab={mobileTab}>
        <div className="col col-left">
          <IntakePanel vm={vm} onSelect={select} />
          <AdopterPanel vm={vm} onMatch={setMatchAdopter} />
        </div>

        <section className="col col-stage" ref={stageColumnRef}>
          <div className="stage-wrap">
            <Stage vm={vm} api={api} focus={stageFocus} />
            <div className="stage-grain" aria-hidden="true" />
            <div className="stage-vignette" aria-hidden="true" />
          </div>
          {isPhone && (
            <MobileStageBar vm={vm} focus={stageFocus} onFocus={setStageFocus} />
          )}
          <StageFooter vm={vm} />
          <WeekStrip vm={vm} />
        </section>

        <div className="col col-right">
          <DetailPanel
            vm={vm}
            onAction={handleAction}
            onFoster={() => setFosterOpen(true)}
            onTruth={() => setTruthOpen(true)}
            onArchive={() => setArchiveOpen(true)}
            onGlossary={() => setGlossaryOpen(true)}
          />
          <LogPanel key={vm.runId} vm={vm} />
          <MemoPanel key={vm.runId} vm={vm} />
        </div>
      </main>

      <nav className="mobile-tabs" aria-label={t("nav.panels")}>
        <TabButton
          active={mobileTab === "intake"}
          note={
            vm.newcomers.length > 0
              ? t("tabs.new", { n: vm.newcomers.length })
              : undefined
          }
          ariaLabel={
            vm.newcomers.length > 0
              ? t("tabs.aria.intake", { n: vm.newcomers.length })
              : undefined
          }
          onClick={() => selectTab("intake")}
          label={t("tabs.intake")}
        />
        <TabButton
          active={mobileTab === "desk"}
          note={
            vm.adopters.length > 0
              ? t("tabs.waiting", { n: vm.adopters.length })
              : undefined
          }
          ariaLabel={
            vm.adopters.length > 0
              ? t("tabs.aria.desk", { n: vm.adopters.length })
              : undefined
          }
          onClick={() => selectTab("desk")}
          label={t("tabs.desk")}
        />
        <TabButton
          active={mobileTab === "care"}
          onClick={() => selectTab("care")}
          label={t("tabs.care")}
        />
        <TabButton
          active={mobileTab === "log"}
          onClick={() => selectTab("log")}
          label={t("tabs.log")}
        />
        <button type="button" className="mobile-end" onClick={endDay} disabled={vm.phase !== "day"}>
          {t("hud.endDay")}
        </button>
      </nav>

      <IntroModal open={introOpen} vm={vm} onClose={beginWeek} />
      <HelpModal open={helpOpen} vm={vm} onClose={() => setHelpOpen(false)} />
      <ArchiveModal open={archiveOpen} vm={vm} onClose={() => setArchiveOpen(false)} />
      <ActionsModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
      <MatchModal
        open={!!matchAdopter}
        vm={vm}
        adopterId={matchAdopter}
        api={api}
        onClose={() => setMatchAdopter(null)}
      />
      <FosterModal
        open={fosterOpen}
        vm={vm}
        animal={vm.selected}
        onChoose={(slotId) => {
          if (!vm.selected) return;
          api.dispatch({ type: "foster", id: vm.selected.id, slotId });
          setFosterOpen(false);
        }}
        onClose={() => setFosterOpen(false)}
      />
      <TruthModal
        open={truthOpen}
        animal={vm.selected}
        onClose={() => setTruthOpen(false)}
        onArchive={() => {
          setTruthOpen(false);
          setArchiveOpen(true);
        }}
      />
      <ConfirmModal
        open={confirmEuth}
        title={t("euth.title", { name: vm.selected?.name ?? t("common.thisAnimal") })}
        body={t("euth.body")}
        confirmLabel={t("euth.confirm")}
        tone="bad"
        onConfirm={() => {
          if (vm.selected) api.dispatch({ type: "euthanize", id: vm.selected.id });
        }}
        onClose={() => setConfirmEuth(false)}
      />
      <ConfirmModal
        open={confirmEnd}
        title={t("endDay.title")}
        body={t("endDay.body", {
          actionsLabel: t(
            vm.actionsLeft === 1 ? "count.action.one" : "count.action.other",
            { n: vm.actionsLeft }
          ),
          adoptersLabel: t(
            vm.adopters.length === 1 ? "count.adopter.one" : "count.adopter.other",
            { n: vm.adopters.length }
          ),
        })}
        confirmLabel={t("endDay.confirm")}
        onConfirm={() => api.dispatch({ type: "endDay" })}
        onClose={() => setConfirmEnd(false)}
      />
      <ConfirmModal
        open={confirmNew}
        title={t("newWeek.title")}
        body={t("newWeek.body")}
        confirmLabel={t("newWeek.confirm")}
        onConfirm={newWeek}
        onClose={() => setConfirmNew(false)}
      />
      <NightReportModal vm={vm} onNext={() => api.dispatch({ type: "nextDay" })} />
      <FinalReportModal
        vm={vm}
        isPhone={isPhone}
        onArchive={() => setArchiveOpen(true)}
        onNewWeek={() => setConfirmNew(true)}
      />
    </div>
  );
}

function TabButton({
  active,
  note,
  ariaLabel,
  onClick,
  label,
}: {
  active: boolean;
  note?: string;
  ariaLabel?: string;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className={`tab-btn${active ? " is-active" : ""}`}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={ariaLabel}
    >
      <span className="tab-copy">
        <span className="tab-label">{label}</span>
        {note && <span className="tab-note">{note}</span>}
      </span>
    </button>
  );
}

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === "undefined" ? false : window.matchMedia(query).matches
  );

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}
