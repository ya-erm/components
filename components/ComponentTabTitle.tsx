"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, type ComponentProps } from "react";
import { componentTabTitle } from "@/lib/component-tab-title";

let pendingTitle: { pathname: string; title: string; previousTitle: string } | undefined;

function restoreTitle(title: string, previousTitle: string) {
  if (document.title === title) document.title = previousTitle;
}

function clearPendingTitle(pathname: string) {
  if (!pendingTitle || pendingTitle.pathname === pathname) return;
  restoreTitle(pendingTitle.title, pendingTitle.previousTitle);
  pendingTitle = undefined;
}

export function ComponentDetailsLink({
  name,
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & {
  name: string;
  href: string;
}) {
  return (
    <Link
      {...props}
      href={href}
      onNavigate={() => {
        const title = componentTabTitle(name);
        const previousTitle = pendingTitle?.title === document.title
          ? pendingTitle.previousTitle
          : document.title;
        pendingTitle = {
          pathname: new URL(href, location.href).pathname,
          title,
          previousTitle,
        };
        document.title = title;
      }}
    />
  );
}

export function ComponentTitleNavigation() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    clearPendingTitle(pathname);
  }, [pathname]);

  useEffect(() => {
    function handlePopState() {
      clearPendingTitle(location.pathname);
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  return null;
}

export function useComponentTabTitle(title?: string) {
  useLayoutEffect(() => {
    if (!title) return;
    clearPendingTitle(location.pathname);
    const previousTitle = pendingTitle?.previousTitle ?? document.title;
    pendingTitle = undefined;
    document.title = title;
    return () => restoreTitle(title, previousTitle);
  }, [title]);
}
