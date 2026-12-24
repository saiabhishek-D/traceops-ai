"use client";

import { Activity, ArrowUpRight, Bell, ChevronDown, ChevronRight, CircleHelp, Command, Menu, Moon, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { dateLabel } from "../../lib/monitoring/format";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "../ui/dropdown";
import { navigation } from "./navigation";
import { useWorkspace } from "./workspace";

const apiLabels = { checking: "Checking API", reachable: "API reachable", unavailable: "API unavailable" };

function Brand() {
  const { pathFor } = useWorkspace();
  return <Link href={pathFor("/")} className="brand" aria-label="TraceOps AI overview">
    <span className="brand-symbol"><Activity size={21} strokeWidth={2.4} /></span>
    <span className="brand-copy">TraceOps <small>AI</small><em>Operations workspace</em></span>
  </Link>;
}

function Navigation({ close }: { close?: () => void }) {
  const pathname = usePathname();
  const { pathFor } = useWorkspace();
  return <nav aria-label="Workspace" className="workspace-nav">
    <p className="nav-label">WORKSPACE</p>
    {navigation.map(({ path, title, icon: Icon }) => <Link key={path} href={pathFor(path)} onClick={close}
      aria-current={pathname === pathFor(path) ? "page" : undefined} aria-label={title} title={title}>
      <Icon size={18} strokeWidth={1.8} /><span>{title}</span>
    </Link>)}
  </nav>;
}

export function ApiIndicator() {
  const { apiStatus, publicDemo } = useWorkspace();
  if (publicDemo) return <span className="api-indicator"><i className="status-dot" />Browser-only demo</span>;
  return <span className={"api-indicator " + apiStatus} role="status" title="Live FastAPI process liveness">
    <i className="status-dot" />{apiLabels[apiStatus]}
  </span>;
}

function SearchDialog() {
  const { workspace, pathFor } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const term = query.trim().toLowerCase();
  const pages = navigation.filter(({ title }) => title.toLowerCase().includes(term));
  const services = term ? workspace?.monitors.filter(({ name, endpoint }) => (name + " " + endpoint).toLowerCase().includes(term)) ?? [] : [];

  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        trigger.current?.click();
      }
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  return <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (!value) setQuery(""); }}>
    <DialogTrigger asChild>
      <button ref={trigger} className="search-trigger" aria-label="Search workspace"><Search size={17} /><span>Search workspace…</span><kbd><Command size={11} /> K</kbd></button>
    </DialogTrigger>
    <DialogContent className="search-dialog">
      <DialogTitle className="dialog-title">Search workspace</DialogTitle>
      <DialogDescription className="muted">Find a page or monitored service.</DialogDescription>
      <input className="field" aria-label="Search pages and services" placeholder="Search pages and services…" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="search-results">
        {pages.map(({ path, title, icon: Icon }) => <Link href={pathFor(path)} onClick={() => setOpen(false)} key={path}><Icon size={16} />{title}<ChevronRight size={15} /></Link>)}
        {services.slice(0, 8).map(({ id, name }) => <Link href={pathFor("/services?query=" + encodeURIComponent(name))} onClick={() => setOpen(false)} key={id}><Activity size={16} />{name}<ChevronRight size={15} /></Link>)}
        {pages.length === 0 && services.length === 0 && <p className="muted">No matching pages or services.</p>}
      </div>
    </DialogContent>
  </Dialog>;
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { workspace, refreshing, refresh, theme, setTheme, mode, signOut, pathFor, publicDemo } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const page = navigation.find(({ path }) => pathFor(path) === pathname)?.title ?? "Workspace";
  const notices = workspace?.notices ?? [];
  const unread = notices.filter((notice) => !notice.read).length;

  return <div className={"app-frame" + (collapsed ? " sidebar-collapsed" : "")}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="desktop-sidebar">
      <div className="sidebar-main"><Brand /><Navigation /></div>
      <div className="sidebar-bottom">
        <Link className="sidebar-help" href={pathFor("/settings")}><CircleHelp size={17} /><span>Workspace settings</span><ArrowUpRight size={15} /></Link>
        <div className="sidebar-status"><ApiIndicator /></div>
      </div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <div className="breadcrumbs">
          <Button variant="ghost" className="icon-button collapse-trigger" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</Button>
          <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
            <DialogTrigger asChild><Button variant="ghost" className="icon-button mobile-trigger" aria-label="Open menu"><Menu size={20} /></Button></DialogTrigger>
            <DialogContent className="mobile-drawer">
              <DialogTitle className="sr-only">Workspace menu</DialogTitle><DialogDescription className="sr-only">Navigate TraceOps AI.</DialogDescription>
              <Brand /><Navigation close={() => setMobileOpen(false)} /><ApiIndicator />
            </DialogContent>
          </Dialog>
          <span className="breadcrumb-parent">Workspace</span><ChevronRight className="breadcrumb-separator" size={14} /><strong>{page}</strong>
        </div>
        <div className="top-actions">
          <SearchDialog />
          <Button variant="ghost" className="icon-button top-refresh" aria-label="Refresh workspace" title="Refresh workspace" disabled={refreshing} onClick={() => void refresh()}><RefreshCw size={17} className={refreshing ? "refreshing" : undefined} /></Button>
          <Button variant="ghost" className="icon-button" aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"} title="Toggle theme"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={17} /> : <Sun size={18} />}</Button>
          <Dropdown>
            <DropdownTrigger asChild><Button variant="ghost" className="icon-button notification-trigger" aria-label={unread ? "Notifications, " + unread + " unread" : "Notifications"}><Bell size={18} />{unread > 0 && <i />}</Button></DropdownTrigger>
            <DropdownContent>
              <DropdownLabel>Notifications</DropdownLabel>
              {notices.slice(0, 3).map((notice) => <DropdownItem asChild key={notice.id}><Link href={pathFor("/alerts")}><span>{notice.title}<small>{dateLabel(notice.at)}{mode === "demo" ? " · Demo" : ""}</small></span></Link></DropdownItem>)}
              {!notices.length && <DropdownLabel className="muted">No notifications</DropdownLabel>}
              <DropdownSeparator /><DropdownItem asChild><Link href={pathFor("/alerts")}>View alerts <ArrowUpRight size={14} /></Link></DropdownItem>
            </DropdownContent>
          </Dropdown>
          <Dropdown>
            <DropdownTrigger asChild><Button variant="ghost" className="profile-trigger" aria-label={mode === "demo" ? "Demo profile" : "Workspace profile"}><span className="avatar">{workspace?.email?.slice(0, 2).toUpperCase() || "TO"}</span><ChevronDown size={13} /></Button></DropdownTrigger>
            <DropdownContent><DropdownLabel>{mode === "demo" ? "TraceOps demo" : workspace?.email ?? "TraceOps account"}</DropdownLabel>
              <DropdownSeparator /><DropdownItem asChild><Link href={pathFor("/settings")}>Workspace settings</Link></DropdownItem>
              {publicDemo && <DropdownItem asChild><Link href="/">Exit demo</Link></DropdownItem>}
              {workspace?.email && <DropdownItem onSelect={() => void signOut()}>Sign out</DropdownItem>}
            </DropdownContent>
          </Dropdown>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="dashboard-main">{children}</main>
    </div>
  </div>;
}
