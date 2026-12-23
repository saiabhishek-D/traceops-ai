import Link from "next/link";

export default function NotFound() {
  return <section className="panel empty-state"><h1>Page unavailable</h1><p>The requested workspace page could not be found.</p><Link className="text-link" href="/">Return to overview</Link></section>;
}
