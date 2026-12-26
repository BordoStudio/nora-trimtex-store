"use client";

import { openContactChat } from "@/lib/contact-chat";

/** Opens the question window from a plain place on the page. */
export function AskButton({ children }: { children: React.ReactNode }) {
  return <button type="button" className="ask-button" onClick={() => openContactChat("")}>{children}</button>;
}
