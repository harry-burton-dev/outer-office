// Colour schemes (OUT-85): the diary's base colouring, by what it is trying to
// show. One is always set; Default is the fallback. A lens draws over the top.
export type SchemeId = "default" | "rack";

export interface Scheme {
  id: SchemeId;
  name: string;
  /** One line for the menu: what the colours mean. */
  hint: string;
}

export const DEFAULT_SCHEME: SchemeId = "default";

export const SCHEMES: readonly Scheme[] = [
  { id: "default", name: "Default", hint: "Each meeting in its first tag's colour; a hard clash is hatched." },
  { id: "rack", name: "Rack Focus", hint: "Firm meetings come forward; holds and routine blocks recede; hard clashes are coral." },
];
