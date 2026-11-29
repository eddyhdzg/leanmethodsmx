/// <reference types="vite/client" />

/** English routes on (M3). vite.config.ts `define`, from src/lib/build-env.ts. */
declare const __FEATURE_EN__: boolean;

/** PUBLIC_CONTACT, validated (vite.config.ts `define`, src/lib/build-env.ts). */
declare const __CONTACT__: import("./content/schema").Contact | null;

interface ImportMetaEnv {
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
