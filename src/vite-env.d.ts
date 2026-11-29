/// <reference types="vite/client" />

/** English routes on (M3). vite.config.ts `define`, from src/lib/build-env.ts. */
declare const __FEATURE_EN__: boolean;

interface ImportMetaEnv {
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
