import type { RequestListener, Server } from "node:http";
import type { DraftSalons } from "../src/multiplayer-draft/index.ts";
import type { FinalDeckCoach } from "../src/coach-advice/final-deck-coach.ts";
import type { TournamentCoordinator, TournamentObservability } from "../src/tournaments/index.ts";
import type { CoachLanguageModel } from "../src/coach-advice/coach-language-model.ts";
import type { AskAi } from "../src/cube-creation/concept.ts";
import type { TranslationProviders } from "../src/proxy-scans/translate.ts";
import type { AskModel } from "../src/lumen/coach.ts";
import type { EmailIdentity, LumenStore } from "../src/lumen/types.ts";
import type { SoloDraftStore } from "../src/solo-draft/solo-draft-store.ts";

export interface CreateRequestHandlerOptions {
  readonly sitePassword?: string;
  readonly authEnabled?: boolean;
  readonly isTestEnv?: boolean;
  /** Read the client address from X-Real-IP (defaults to true on Railway only). */
  readonly trustProxyHeaders?: boolean;
  readonly reportsDirectory?: string;
  readonly adminDraftsPath?: string;
  readonly leaderboardPath?: string;
  readonly multiplayerCoordinator?: DraftSalons;
  readonly tournamentCoordinator?: TournamentCoordinator;
  readonly tournamentObservability?: TournamentObservability;
  readonly finalDeckCoach?: FinalDeckCoach;
  readonly multiplayerDraftPath?: string;
  readonly multiplayerResumeSecret?: string;
  readonly multiplayerNow?: () => string;
  /** Durable store for in-progress Solo sessions (defaults to draft-sessions/ in the workshop folder, else in data/). */
  readonly soloDraftStore?: SoloDraftStore;
  readonly soloSessionsDirectory?: string;
  readonly dailyPickNow?: () => Date;
  /** Advice provider for Solo; `null` forces the deterministic engine. */
  readonly soloLanguageModel?: CoachLanguageModel | null;
  /** Origins allowed to call the API cross-origin (defaults to CORS_ALLOWED_ORIGINS). */
  readonly corsAllowedOrigins?: string;
  /** Workshop folder (defaults to CUBE_WORKSHOP_DIR); drafts in progress are kept there too. */
  readonly workshopDirectory?: string;
  /** AI that designs guild cubes; tests get none unless they inject one. */
  readonly cubeCreationAi?: AskAi;
  /** Lumen accounts and matches (default to Supabase; tests get none unless injected). */
  readonly lumenStore?: LumenStore;
  readonly lumenIdentity?: EmailIdentity;
  /** Everyone needs an account (defaults to true once accounts are stored, unless ACCOUNT_REQUIRED=0). */
  readonly accountRequired?: boolean;
  readonly lumenAsk?: AskModel;
  /** Public address used in sign-in e-mails (defaults to SITE_URL). */
  readonly siteUrl?: string;
  readonly proxyTranslation?: TranslationProviders;
  readonly proxyScansCatalogPath?: string;
  readonly proxyScansImageCacheDir?: string;
  readonly proxyScansFetch?: typeof fetch;
  /** Folder of optional user-supplied proxy card fonts (defaults to data/fonts/). */
  readonly proxyScansFontsDir?: string;
}

export function createRequestHandler(options?: CreateRequestHandlerOptions): RequestListener;
export const server: Server;
