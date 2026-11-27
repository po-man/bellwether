export type Listener = () => void;

/**
 * Framework-agnostic observable store. React binds via useSyncExternalStore;
 * Pixi subscribes directly. The domain never sees this.
 */
export class Store<T> {
  private state: T;
  private listeners = new Set<Listener>();

  constructor(initial: T) {
    this.state = initial;
  }

  getState = (): T => this.state;

  setState = (next: T): void => {
    this.state = next;
    for (const listener of this.listeners) listener();
  };

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}
