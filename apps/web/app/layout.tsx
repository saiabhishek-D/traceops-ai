import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DashboardShell } from "../components/dashboard/shell";
import { WorkspaceProvider } from "../components/dashboard/workspace";
import "./globals.css";

export const metadata: Metadata = {
  title: "TraceOps AI",
  description: "API monitoring and incident detection",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <WorkspaceProvider><DashboardShell>{children}</DashboardShell></WorkspaceProvider>
      </body>
    </html>
  );
}
