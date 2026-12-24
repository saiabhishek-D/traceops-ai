import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/shell";
import { WorkspaceProvider } from "@/components/dashboard/workspace";

export const metadata = { title: "Interactive demo | TraceOps AI" };

export default function DemoLayout({ children }: { children: ReactNode }) {
  return <WorkspaceProvider publicDemo><DashboardShell>{children}</DashboardShell></WorkspaceProvider>;
}
