import { useEffect, useRef } from "react";
import type { GameViewModel } from "../../contracts";
import type { GameApi, StageFocus } from "../api";
import { StageView } from "../stage/StageView";

export function Stage({
  vm,
  api,
  focus,
}: {
  vm: GameViewModel;
  api: GameApi;
  focus: StageFocus;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<StageView | null>(null);
  const vmRef = useRef(vm);
  const focusRef = useRef(focus);
  vmRef.current = vm;
  focusRef.current = focus;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const stage = new StageView();
    let alive = true;
    stage
      .mount(host, {
        onSelect: (id) => api.dispatch({ type: "select", id }),
      })
      .then(() => {
        if (!alive) {
          stage.destroy();
          return;
        }
        stageRef.current = stage;
        stage.setFocus(focusRef.current);
        stage.render(vmRef.current, vmRef.current.events);
      })
      .catch((error) => {
        console.error("Stage failed to mount", error);
      });
    return () => {
      alive = false;
      stageRef.current = null;
      stage.destroy();
    };
  }, [api]);

  useEffect(() => {
    stageRef.current?.render(vm, vm.events);
  }, [vm]);

  useEffect(() => {
    stageRef.current?.setFocus(focus);
  }, [focus]);

  return <div className="stage" ref={hostRef} role="img" aria-label="The north wing: kennels, foster room and corridor. Animal actions are available in the panels." />;
}
