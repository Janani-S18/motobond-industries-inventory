import { useEffect, useState } from "react";

export interface Route {
  path: string;
  query: URLSearchParams;
}

const NAV_EVENT = "motobond:navigate";
const LEGACY: Record<string, string> = { "#employee": "/employee/dashboard", "#admin": "/admin/dashboard" };

/** Older links used hash routes (#/admin/products); move them to clean, crawlable paths. */
function migrateLegacyHash() {
  const { hash } = window.location;
  if (LEGACY[hash]) window.history.replaceState(null, "", LEGACY[hash]);
  else if (hash.startsWith("#/")) window.history.replaceState(null, "", hash.slice(1) || "/");
}

function parse(): Route {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return { path, query: new URLSearchParams(window.location.search) };
}

export function navigate(to: string, { replace = false } = {}) {
  const current = window.location.pathname + window.location.search;
  if (current === to) return;
  if (replace) window.history.replaceState(null, "", to);
  else window.history.pushState(null, "", to);
  window.dispatchEvent(new Event(NAV_EVENT));
}

export function useRoute() {
  const [route, setRoute] = useState(() => {
    migrateLegacyHash();
    return parse();
  });
  useEffect(() => {
    const onChange = () => {
      setRoute(parse());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onChange);
    window.addEventListener(NAV_EVENT, onChange);
    return () => {
      window.removeEventListener("popstate", onChange);
      window.removeEventListener(NAV_EVENT, onChange);
    };
  }, []);
  return route;
}

const SITE = "Motobond Industries";

/** Keeps the document title, description and canonical URL in sync with the current page. */
export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    document.title = title === SITE ? `${SITE} | Industrial Adhesive Tape Solutions` : `${title} | ${SITE}`;
    if (description) {
      let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!meta) {
        meta = document.createElement("meta");
        meta.name = "description";
        document.head.appendChild(meta);
      }
      meta.content = description;
    }
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = window.location.origin + window.location.pathname;
  }, [title, description]);
}
