const configured = (import.meta.env.VITE_GAME_URL as string | undefined)?.trim();

/**
 * The public game URL is a build-time Vite env value. In local development we
 * fall back to the current page so the poster and share text still make sense.
 */
export const GAME_URL =
  configured && configured.length
    ? configured
    : typeof window !== "undefined"
      ? window.location.origin + window.location.pathname
      : "";

export const GAME_URL_DISPLAY = GAME_URL.replace(/^https?:\/\//, "").replace(/\/$/, "");
