const configured = (import.meta.env.VITE_GAME_URL as string | undefined)?.trim();

export const GAME_URL =
  configured && configured.length
    ? configured
    : typeof window !== "undefined"
      ? window.location.origin + window.location.pathname
      : "";
