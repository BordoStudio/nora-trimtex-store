/** Prices look the same on cards, on the product page and in the cart, in every language. */
export const usd = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
