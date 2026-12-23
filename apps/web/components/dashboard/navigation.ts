import { Activity, Bell, Blocks, CircleAlert, Gauge, LayoutDashboard, ScanLine, Settings } from "lucide-react";

export const navigation = [
  { id: "overview", path: "/", title: "Overview", icon: LayoutDashboard },
  { id: "services", path: "/services", title: "Services", icon: Blocks },
  { id: "monitors", path: "/monitors", title: "API Monitors", icon: Gauge },
  { id: "incidents", path: "/incidents", title: "Incidents", icon: CircleAlert },
  { id: "anomalies", path: "/anomalies", title: "Anomaly Detection", icon: ScanLine },
  { id: "alerts", path: "/alerts", title: "Alerts", icon: Bell },
  { id: "activity", path: "/activity", title: "Activity Logs", icon: Activity },
  { id: "settings", path: "/settings", title: "Settings", icon: Settings },
] as const;

export type Section = (typeof navigation)[number]["id"];
