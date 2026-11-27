import type { GameViewModel, MatchPreview, PlayerIntent } from "../contracts";

export type StageFocus = "all" | "dog" | "cat" | "small";

/** The only surface the view is allowed to call on the application. */
export interface ViewStore {
  subscribe(listener: () => void): () => void;
  getState(): GameViewModel;
}

export interface GameApi {
  dispatch(intent: PlayerIntent): void;
  previewMatch(adopterId: string, animalId: string): MatchPreview | null;
  serveAdopter(adopterId: string, animalId: string): { success: boolean; text: string } | null;
  newGame(seed?: number): void;
  shareUrl(): string;
  clearSave(): void;
}

export type { GameViewModel, MatchPreview, PlayerIntent };
