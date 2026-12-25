import Link from "next/link";

/* Addresses outside the languages. Kept static: see the note in layout.tsx. */
export default function NotFound() {
  return <main className="lv-plain-lost">
    <h1>Nora TrimTex</h1>
    <p>This page does not exist.</p>
    <nav aria-label="Languages"><Link href="/ru">Русский</Link><Link href="/uk">Українська</Link><Link href="/de">Deutsch</Link><Link href="/en">English</Link></nav>
  </main>;
}
