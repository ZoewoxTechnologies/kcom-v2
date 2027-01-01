/** Escapes `\`, `%` and `_` so the text matches literally inside a LIKE pattern. */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** A LIKE pattern matching the text anywhere, treating `%` and `_` in it literally. */
export const likePattern = (text: string) => `%${escapeLike(text)}%`;
