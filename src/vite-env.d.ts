/// <reference types="vite/client" />

/** English routes on (M3). vite.config.ts `define`, from src/lib/build-env.ts. */
declare const __FEATURE_EN__: boolean;

/** The site this build serves. vite.config.ts `define`, siteFor in build-env. */
declare const __SITE__: import("./lib/build-env").Site;

interface ImportMetaEnv {
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
