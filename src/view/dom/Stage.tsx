import { useEffect, useRef } from "react";
import type { GameViewModel } from "../../contracts";
import type { GameApi } from "../api";
import { StageView } from "../stage/StageView";

export function Stage({ vm, api }: { vm: GameViewModel; api: GameApi }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<StageView | null>(null);
  const vmRef = useRef(vm);
  vmRef.current = vm;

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

  return <div className="stage" ref={hostRef} role="img" aria-label="The north wing: kennels, foster room and corridor. Animal actions are available in the panels." />;
}
