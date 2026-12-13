/**
 * Cache Components needs every generateStaticParams to return at least one entry. On a fresh
 * database (first deploy, before the first import) there are no states or stores yet, so build a
 * placeholder instead; the page finds no such slug and renders the 404 page.
 */
export const PLACEHOLDER_SLUG = "not-imported-yet";

export function atLeastOne<T>(params: T[], placeholder: T): T[] {
  return params.length > 0 ? params : [placeholder];
}
