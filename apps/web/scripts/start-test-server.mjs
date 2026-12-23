import { cp } from "node:fs/promises";

const build = new URL("../.next/", import.meta.url);
const standalone = new URL("standalone/", build);
await cp(new URL("static/", build), new URL(".next/static/", standalone), { recursive: true });

process.env.HOSTNAME = "127.0.0.1";
process.env.PORT = process.argv[2] ?? "3100";
process.env.TRACEOPS_DATA_MODE ??= "demo";
await import(new URL("server.js", standalone).href);
