import { notFound } from "next/navigation";
import { WorkspaceRoute, sections } from "@/components/dashboard/workspace-route";

export function generateStaticParams() {
  return [{ section: [] }, ...sections().map(({ section }) => ({ section: [section] }))];
}

export default async function DemoPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section = [] } = await params;
  if (section.length > 1 || section[0] === "overview") notFound();
  return <WorkspaceRoute section={section[0]} />;
}
