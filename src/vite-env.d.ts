/// <reference types="vite/client" />

/** English routes on (M3). vite.config.ts `define`, from src/lib/build-env.ts. */
declare const __FEATURE_EN__: boolean;

/** PUBLIC_CONTACT, validated (vite.config.ts `define`, src/lib/build-env.ts). */
declare const __CONTACT__: import("./content/schema").Contact | null;

/** Web Analytics beacon token, production builds only (webAnalyticsToken). */
declare const __CF_WEB_ANALYTICS_TOKEN__: string | null;

/** The site this build serves. vite.config.ts `define`, siteFor in build-env. */
declare const __SITE__: import("./lib/build-env").Site;

interface ImportMetaEnv {
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}

/** An image imported with `?picture` (vite.config.ts), for ResponsiveImage. */
declare module "*?picture" {
  const picture: import("vite-imagetools").Picture;
  export default picture;
}
declare module "*&picture" {
  const picture: import("vite-imagetools").Picture;
  export default picture;
}

/** An image imported with `&lightbox` (vite.config.ts): ZoomableImage's full size. */
declare module "*&lightbox" {
  const image: import("./components/content/zoomable-image").FullImage;
  export default image;
}

/** The search index per locale (scripts/build-search-index.ts), for the Worker. */
declare module "virtual:search-index" {
  type SearchIndex = import("./lib/search/score").SearchIndex;
  export const searchIndexes: {
    readonly en?: SearchIndex;
    readonly es: SearchIndex;
  };
}
