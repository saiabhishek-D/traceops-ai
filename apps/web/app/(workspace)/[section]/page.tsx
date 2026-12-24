import { navigation } from "@/components/dashboard/navigation";
import { WorkspaceRoute, sections } from "@/components/dashboard/workspace-route";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return sections();
}

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const page = navigation.find(({ id }) => id === section && id !== "overview");
  return page ? { title: page.title + " | TraceOps AI" } : {};
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "overview") notFound();
  return <WorkspaceRoute section={section} />;
}
