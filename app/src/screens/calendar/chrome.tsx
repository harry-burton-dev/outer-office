// What the Calendar screen hands its views' toolbars: the principal and import
// line under the date, and the view switcher at the right end.
import { createContext, useContext, type ReactNode } from "react";

export interface Chrome {
  line?: string;
  switcher?: ReactNode;
}

export const ChromeContext = createContext<Chrome>({});
export const useChrome = () => useContext(ChromeContext);
