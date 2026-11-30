"use client";

import { useLayoutEffect, useRef } from "react";

type HistoryNavigation = EventTarget & {
  currentEntry: NavigationHistoryEntry | null;
};

type HistoryNavigationEvent = Event & {
  navigationType: string;
  destination: { sameDocument: boolean; url: string };
};

let guardHistoryTraversal: ((event: PopStateEvent) => void) | undefined;

export function ComponentLeaveHistory() {
  useLayoutEffect(() => {
    const handlePopState = (event: PopStateEvent) => guardHistoryTraversal?.(event);
    window.addEventListener("popstate", handlePopState, true);
    return () => window.removeEventListener("popstate", handlePopState, true);
  }, []);
  return null;
}

export function useComponentLeaveWarning(message: string | null) {
  const allowed = useRef(false);

  useLayoutEffect(() => {
    if (!message) {
      allowed.current = false;
      return;
    }
    const pathname = location.pathname;
    const historyNavigation = (window as Window & { navigation?: HistoryNavigation }).navigation;
    const getHistoryIndex = () => historyNavigation?.currentEntry?.index;
    const warning = message;
    let historyIndex = getHistoryIndex();
    let restoring = false;

    function beforeUnload(event: BeforeUnloadEvent) {
      if (allowed.current) return;
      event.preventDefault();
      event.returnValue = true;
    }

    function confirmTraversal() {
      if (allowed.current) return true;
      allowed.current = window.confirm(warning);
      return allowed.current;
    }

    function navigate(event: Event) {
      const { navigationType, destination } = event as HistoryNavigationEvent;
      if (navigationType !== "traverse" || !event.cancelable || !destination.sameDocument) return;
      if (new URL(destination.url).pathname !== pathname && !confirmTraversal())
        event.preventDefault();
    }

    function popState(event: PopStateEvent) {
      const index = getHistoryIndex();
      if (restoring || location.pathname === pathname) {
        restoring = false;
        historyIndex = index;
        return;
      }
      if (confirmTraversal()) return;

      // App Router handles popstate after this listener. Keep the live form
      // mounted while restoring the original history entry.
      event.stopImmediatePropagation();
      restoring = true;
      const offset = historyIndex != null && index != null ? historyIndex - index : 1;
      window.history.go(offset || 1);
    }

    window.addEventListener("beforeunload", beforeUnload);
    historyNavigation?.addEventListener("navigate", navigate);
    guardHistoryTraversal = popState;
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      historyNavigation?.removeEventListener("navigate", navigate);
      if (guardHistoryTraversal === popState) guardHistoryTraversal = undefined;
    };
  }, [message]);

  function allowLeaving() {
    allowed.current = true;
  }

  function confirmLeaving() {
    if (message && !window.confirm(message)) return false;
    allowLeaving();
    return true;
  }

  return { allowLeaving, confirmLeaving };
}
