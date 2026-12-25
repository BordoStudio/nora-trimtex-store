import { notFound } from "next/navigation";

/* Any unknown address inside a language opens our own "not found" page, with the header and the footer. */
export default function UnknownPage() {
  notFound();
}
