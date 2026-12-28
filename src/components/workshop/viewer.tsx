"use client";
import { loadPage } from "@/lib/client-api";
import { createContext, useCallback, useContext } from "react";
import type { CurrentUser } from "@/lib/auth/types";
import { loginHref } from "@/lib/auth/return-to";
import { feedHref, type UrlState } from "@/lib/url-state";

const Viewer = createContext<CurrentUser | null>(null);
export const ViewerProvider = Viewer.Provider;
export const useViewer = () => useContext(Viewer);

/** Runs an action for a signed-in person. A guest goes to log in and comes back to the same place, ready to continue. */
export function useSignedIn() {
  const viewer = useViewer();
  return useCallback((action: () => void, comeBackTo: UrlState) => {
    if (viewer) action();
    else loadPage(loginHref(feedHref(comeBackTo)));
  }, [viewer]);
}
