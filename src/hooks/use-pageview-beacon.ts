import { useLocation } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { localizeHref } from "@/paraglide/runtime.js";

/**
 * One first-party page view per path change, posted to /api/pv. A beacon,
 * not a server-side write, because public pages are prerendered and never
 * reach the Worker. The Worker decides what to keep (src/server/pageview.ts).
 */
export function usePageviewBeacon() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const first = useRef<boolean>(true);
  useEffect(() => {
    // The landing view carries the external referrer; later ones are in-app.
    const referrer = first.current ? document.referrer : "";
    first.current = false;
    // The router's path is de-localized; store the public one (`/en/...`).
    const body = JSON.stringify({ path: localizeHref(pathname), referrer });
    try {
      navigator.sendBeacon("/api/pv", body);
    } catch {
      // Analytics never breaks navigation.
    }
  }, [pathname]);
}
