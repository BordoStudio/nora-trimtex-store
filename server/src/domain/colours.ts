/** Keep in step with colourIds in the storefront's src/lib/product-colour.ts. */
export const colourIds = ["white", "milk", "beige", "yellow", "gold", "orange", "brown", "red", "burgundy", "pink", "purple", "blue", "sky", "turquoise", "green", "grey", "black"];

/** "milk gold" → the same with unknown and repeated words dropped, three colours at most. */
export const cleanColours = (value: unknown) => [...new Set(String(value ?? "").split(/[\s,]+/))].filter((colour) => colourIds.includes(colour)).slice(0, 3).join(" ");
