import { expect, test } from "@playwright/test";

test("overview changes the time window and supports keyboard chart tooltips", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Operations overview" })).toBeVisible();
  await expect(page.getByText("Simulated monitoring data")).toBeVisible();
  await page.getByRole("button", { name: "1 hour", exact: true }).click();
  await expect(page.getByRole("button", { name: "1 hour", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Response time · 1 hour")).toBeVisible();
  const chart = page.locator(".response-card");
  const surface = chart.locator("svg[role=application]");
  await surface.focus();
  await page.keyboard.press("ArrowRight");
  await expect(chart.locator(".recharts-tooltip-wrapper")).toBeVisible();
  for (const range of ["7 days", "30 days", "24 hours"]) {
    await page.getByRole("button", { name: range, exact: true }).click();
    await expect(page.getByText("Response time · " + range)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("validates, creates, filters, edits, persists and deletes a demo monitor", async ({ page }) => {
  await page.goto("/monitors");
  await page.getByRole("button", { name: "Add monitor" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Monitor name").fill("Inventory Edge");
  await dialog.getByLabel("Endpoint URL").fill("ftp://inventory.example.test");
  await dialog.getByRole("button", { name: "Add monitor" }).click();
  await expect(dialog.getByRole("alert")).toContainText("HTTP or HTTPS");
  await dialog.getByLabel("Endpoint URL").fill("https://inventory.example.test/health");
  await dialog.getByRole("button", { name: "Add monitor" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Add monitor" })).toBeFocused();
  await page.getByLabel("Filter by service status").selectOption("Pending");
  await expect(page.getByRole("row", { name: /Inventory Edge/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Checkout API/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Actions for Inventory Edge" }).click();
  await page.getByRole("menuitem", { name: "Edit monitor" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Monitor name").fill("Inventory API");
  await dialog.getByRole("button", { name: "Save monitor" }).click();
  await page.reload();
  await page.getByLabel("Search services").fill("Inventory");
  await expect(page.getByRole("row", { name: /Inventory API/ })).toBeVisible();
  await page.getByRole("button", { name: "Actions for Inventory API" }).click();
  await page.getByRole("menuitem", { name: "Delete monitor" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete monitor" }).click();
  await expect(page.getByText("No matching monitors")).toBeVisible();
});

test("incident triage updates the timeline and anomaly confidence is explicitly simulated", async ({ page }) => {
  await page.goto("/incidents?incident=INC-1042");
  const details = page.getByRole("region", { name: "Incident details" });
  await details.getByRole("button", { name: "Mark as monitoring" }).click();
  await expect(details.getByText("Status changed to monitoring")).toBeVisible();
  await details.getByRole("button", { name: "Resolve incident" }).click();
  await expect(details.getByText("Status changed to resolved")).toBeVisible();
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Anomaly Detection" }).click();
  await expect(page.getByText("Simulated ML results")).toBeVisible();
  await page.getByLabel("Filter anomalies by service").selectOption("Payments API");
  await expect(page.getByRole("region", { name: "Anomaly explanation" }).getByText("89% simulated confidence", { exact: false })).toBeVisible();
  await expect(page.getByText("326 ms", { exact: true })).toBeVisible();
});

test("checks every route and uses search, notifications and persisted theme", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Workspace" });
  for (const label of ["Services", "API Monitors", "Incidents", "Anomaly Detection", "Alerts", "Activity Logs", "Settings", "Overview"]) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(nav.getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name: label === "Overview" ? "Operations overview" : label })).toBeVisible();
  }
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog");
  await search.getByLabel("Search pages and services").fill("checkout");
  await search.getByRole("link", { name: "Checkout API" }).click();
  await expect(page.getByLabel("Search services")).toHaveValue("Checkout API");
  await page.getByRole("button", { name: "Notifications, 2 unread" }).click();
  await page.getByRole("menuitem", { name: "View alerts" }).click();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await page.getByLabel("Unread only").check();
  await expect(page.getByText("No alerts")).toBeVisible();
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const missing = await page.goto("/does-not-exist");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
});

test("mobile menu and every dashboard route fit at mobile and tablet widths", async ({ page }) => {
  test.setTimeout(120_000);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    for (const path of ["/", "/services", "/monitors", "/incidents", "/anomalies", "/alerts", "/activity", "/settings"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const size = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, page: document.documentElement.scrollWidth }));
      expect(size.page, path + " at " + width + "px").toBeLessThanOrEqual(size.viewport);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Workspace menu" });
  await drawer.getByRole("link", { name: "Services", exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("heading", { name: "Services", level: 1 })).toBeVisible();
});

test("refresh updates control liveness and corrupt demo state displays a recoverable error", async ({ page }) => {
  let reachable = false;
  await page.route("**/api/control-status", (route) => route.fulfill({ json: { reachable } }));
  await page.goto("/");
  await expect(page.locator(".desktop-sidebar").getByText("API unavailable")).toBeVisible();
  reachable = true;
  await page.getByRole("button", { name: "Refresh workspace" }).click();
  await expect(page.locator(".desktop-sidebar").getByText("API reachable")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("traceops.workspace.v1", "{"));
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("The demo workspace could not be loaded");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore demo fixtures" }).click();
  await expect(page.getByRole("heading", { name: "Operations overview" })).toBeVisible();
});

test("a live sign-in links to an isolated public demo", async ({ page }) => {
  await page.route("**/api/mode", (route) => route.fulfill({ json: { mode: "live" } }));
  await page.route("**/api/backend/workspace", (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto("/");
  const demoLink = page.getByRole("link", { name: "Explore the interactive demo" });
  await expect(demoLink).toBeVisible();
  const requests: string[] = [];
  page.on("request", (request) => {
    const { origin, pathname } = new URL(request.url());
    if (origin !== new URL(page.url()).origin || pathname.startsWith("/api/")) requests.push(request.url());
  });
  await demoLink.click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByText("Simulated monitoring data")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Workspace" });
  await nav.getByRole("link", { name: "API Monitors" }).click();
  await expect(page).toHaveURL(/\/demo\/monitors$/);
  await page.getByRole("button", { name: "Add monitor" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Monitor name").fill("Browser only check");
  await form.getByLabel("Endpoint URL").fill("https://no-probe.example.test/health");
  await form.getByRole("button", { name: "Add monitor" }).click();
  await expect(page.getByRole("row", { name: /Browser only check/ })).toBeVisible();
  await page.getByRole("button", { name: "Refresh workspace" }).click();
  await page.reload();
  await expect(page.getByRole("row", { name: /Browser only check/ })).toBeVisible();
  await nav.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restore demo fixtures" }).click();
  await nav.getByRole("link", { name: "API Monitors" }).click();
  await expect(page.getByRole("row", { name: /Browser only check/ })).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("live workspace errors do not load simulated data", async ({ page }) => {
  await page.route("**/api/mode", (route) => route.fulfill({ json: { mode: "live" } }));
  await page.route("**/api/backend/workspace", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("The workspace could not be loaded");
  await expect(page.getByText("Simulated monitoring data")).toHaveCount(0);
  await expect(page.getByText("Checkout API")).toHaveCount(0);
});
