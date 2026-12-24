import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "./common";
import { navigation } from "./navigation";
import { WorkspacePage } from "./workspace-pages";

export function sections() {
  return navigation.slice(1).map(({ id }) => ({ section: id }));
}

export function WorkspaceRoute({ section = "overview" }: { section?: string }) {
  const page = navigation.find(({ id }) => id === section);
  if (!page) notFound();
  return <Suspense fallback={<Skeleton cards={page.id === "overview" ? 6 : 3} />}><WorkspacePage section={page.id} /></Suspense>;
}
