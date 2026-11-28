export interface StoragePort {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export interface AnalyticsPort {
  event(name: string, detail?: Record<string, string | number>): void;
}

export interface ClockPort {
  now(): number;
}

export const browserStorage: StoragePort = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
    }
  },
};

export const noopAnalytics: AnalyticsPort = {
  event() {
  },
};

export const browserClock: ClockPort = {
  now: () => Date.now(),
};
