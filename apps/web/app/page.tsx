import { Suspense } from "react";
import { Skeleton } from "../components/dashboard/common";
import { WorkspacePage } from "../components/dashboard/workspace-pages";

export default function Home() {
  return <Suspense fallback={<Skeleton cards={6} />}><WorkspacePage section="overview" /></Suspense>;
}
