// The app's screens and which group each belongs to. No components here, so the
// frame's parts can ask about a screen without loading every screen.

export type Screen = "home" | "calendar" | "triage" | "schedule" | "series" | "import" | "log" | "print" | "inbox" | "today" | "project" | "bin" | "tags" | "templates" | "stats" | "automate" | "alerts";

export type TaskScreen = Extract<Screen, "inbox" | "today" | "project" | "bin">;
const TASK_SCREENS: ReadonlySet<Screen> = new Set<Screen>(["inbox", "today", "project", "bin"]);

export const isTaskScreen = (screen: Screen): screen is TaskScreen => TASK_SCREENS.has(screen);

export type PrincipalTab = Exclude<Screen, TaskScreen | "tags" | "templates" | "stats" | "home" | "automate" | "alerts">;

/** The Calendar's sub-tabs: everything about the chosen principal's diary. */
export const PRINCIPAL_TABS: readonly { screen: PrincipalTab; label: string }[] = [
  { screen: "calendar", label: "Calendar" },
  { screen: "triage", label: "Triage" },
  { screen: "schedule", label: "Schedule Update" },
  { screen: "series", label: "Series" },
  { screen: "import", label: "Import" },
  { screen: "log", label: "Log" },
  { screen: "print", label: "Print" },
];

export const isPrincipalScreen = (screen: Screen): screen is PrincipalTab => PRINCIPAL_TABS.some((t) => t.screen === screen);
