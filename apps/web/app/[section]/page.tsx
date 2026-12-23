import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "../../components/dashboard/common";
import { navigation } from "../../components/dashboard/navigation";
import { WorkspacePage } from "../../components/dashboard/workspace-pages";

export function generateStaticParams() {
  return navigation.slice(1).map(({ id }) => ({ section: id }));
}

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const page = navigation.find(({ id }) => id === section && id !== "overview");
  return page ? { title: page.title + " | TraceOps AI" } : {};
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const page = navigation.find(({ id }) => id === section && id !== "overview");
  if (!page) notFound();
  return <Suspense fallback={<Skeleton />}><WorkspacePage section={page.id} /></Suspense>;
}
