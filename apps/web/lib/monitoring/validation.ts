import type { MonitorInput } from "./types";

export function normalizeMonitor(input: MonitorInput): MonitorInput {
  const name = input.name.trim();
  if (!name || name.length > 100) throw new Error("Enter a monitor name between 1 and 100 characters.");

  const endpoint = input.endpoint.trim();
  if (endpoint.length > 2048 || !/^https?:\/\//i.test(endpoint)) {
    throw new Error("Enter an absolute HTTP or HTTPS URL.");
  }

  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error("Enter a valid endpoint URL.");
  }
  if (!url.hostname || url.username || url.password || endpoint.includes("#")) {
    throw new Error("Use a URL without credentials or a fragment.");
  }
  return { name, endpoint: url.href };
}
