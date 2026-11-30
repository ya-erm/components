import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { currentUserId } from "@/lib/session";
import { readCatalog } from "@/lib/components-repo";
import { componentTabTitle } from "@/lib/component-tab-title";
import { ComponentForm } from "@/components/ComponentForm";
import { ComponentModal } from "@/components/ComponentModal";

export function componentBackHref(value?: string | string[]) {
  const href = Array.isArray(value) ? value[0] : value;
  return href && /^\/projects(?:\/[^/?#]+)?$/.test(href) && !href.includes("..")
    ? href
    : "/components";
}

const loadComponentPage = cache(async (id: string) => {
  const ownerId = await currentUserId();
  if (!ownerId) redirect("/login");

  const { items, orders, shipments, projects } = await readCatalog(ownerId);
  const item = items.find((value) => value.id === id);
  if (!item) notFound();

  const title = item.data.name || "Компонент";
  return {
    item,
    title,
    tabTitle: componentTabTitle(title),
    logistics: { orders, shipments, projects },
  };
});

export async function componentPageMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { tabTitle } = await loadComponentPage((await params).id);
  return { title: tabTitle };
}

export async function ComponentPageContent({ id, modal = false, backHref = "/components" }: { id: string; modal?: boolean; backHref?: string }) {
  const { item, title, tabTitle, logistics } = await loadComponentPage(id);

  const form = (
    <ComponentForm
      id={item.id}
      initial={item.data}
      initialLogistics={logistics}
      title={title}
      backHref={backHref}
      modal={modal}
    />
  );

  return modal ? <ComponentModal tabTitle={tabTitle}>{form}</ComponentModal> : form;
}
