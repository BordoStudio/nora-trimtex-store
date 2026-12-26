"use client";

import { useEffect, useId, useState } from "react";
import { colourIds, type ColourId } from "@/lib/product-colour";
import { colourSwatches, facetLabel, filterCopy, sizeIds, typeIds, type FacetKey, type FilterResult, type Selection } from "@/lib/catalog-filters";
import type { Locale } from "@/lib/i18n";

/** A text field that writes to the address after a pause and follows the address when it changes elsewhere. */
export function useDraft(value: string, commit: (value: string) => void) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const [sent, setSent] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== sent) { setDraft(value); setSent(value); }
  }
  useEffect(() => {
    if (draft === sent) return;
    const timer = window.setTimeout(() => { setSent(draft); commit(draft); }, 200);
    return () => window.clearTimeout(timer);
  });
  const clear = () => { setDraft(""); setSent(""); };
  return { draft, setDraft, clear };
}
export type Draft = ReturnType<typeof useDraft>;

const groups: Array<{ key: FacetKey; title: "type" | "size" | "colour"; values: readonly string[] }> = [
  { key: "types", title: "type", values: typeIds },
  { key: "sizes", title: "size", values: sizeIds },
  { key: "colours", title: "colour", values: colourIds },
];

export function CatalogFilters({ locale, selection, counts, from, to, onToggle }: {
  locale: Locale;
  selection: Selection;
  counts: FilterResult["counts"];
  from: Draft;
  to: Draft;
  onToggle: (key: FacetKey, value: string) => void;
}) {
  const copy = filterCopy[locale];
  const note = useId();
  return <form className="cf-form" onSubmit={(event) => event.preventDefault()}>
    {/* a group with nothing to offer (tassel size among fringes) is left out */}
    {groups.filter(({ key }) => selection[key].length > 0 || Object.values(counts[key]).some(Boolean)).map(({ key, title, values }) => <fieldset key={key} className={`cf-facet is-${key}`} data-facet={key}>
      <legend>{copy[title]}</legend>
      {values.map((value) => {
        const chosen = (selection[key] as string[]).includes(value), count = counts[key][value] || 0;
        return <label key={value} className="cf-option">
          <input type="checkbox" value={value} checked={chosen} disabled={!count && !chosen} onChange={() => onToggle(key, value)} />
          {key === "colours" && <i style={{ backgroundColor: colourSwatches[value as ColourId] }} data-tone={value} aria-hidden="true" />}
          <span>{facetLabel(locale, key, value)}</span>
          <b>{count}</b>
        </label>;
      })}
    </fieldset>)}
    <fieldset className="cf-facet is-price">
      <legend>{copy.price}</legend>
      <div className="cf-price">
        {([["from", from], ["to", to]] as const).map(([name, field]) => <label key={name}><span>{copy[name]}</span><input name={name} inputMode="numeric" autoComplete="off" maxLength={6} value={field.draft} aria-describedby={note} onChange={(event) => field.setDraft(event.target.value.replace(/\D/g, ""))} /></label>)}
      </div>
      <p id={note} hidden={!selection.from && !selection.to}>{copy.priceNote}</p>
    </fieldset>
  </form>;
}
