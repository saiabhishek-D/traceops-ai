import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/shell";
import { WorkspaceProvider } from "@/components/dashboard/workspace";

export default function LiveLayout({ children }: { children: ReactNode }) {
  return <WorkspaceProvider><DashboardShell>{children}</DashboardShell></WorkspaceProvider>;
}
