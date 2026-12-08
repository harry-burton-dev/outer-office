// The content area: the current screen, or the no-principals empty state for
// the screens that follow the principal switch.
import { CalendarScreen } from "@/screens/calendar-screen";
import { HomeScreen } from "@/screens/home-screen";
import { ImportScreen } from "@/screens/import-screen";
import { LogScreen } from "@/screens/log-screen";
import { PrintScreen } from "@/screens/print-screen";
import { SeriesScreen } from "@/screens/series-screen";
import { ScheduleScreen } from "@/screens/schedule-screen";
import { TaskListScreen } from "@/screens/task-list-screen";
import { TagsScreen } from "@/tags/tags-screen";
import { TemplatesScreen } from "@/cards/templates-screen";
import { StatsScreen } from "@/stats/stats-screen";
import { AlertsScreen } from "@/screens/alerts-screen";
import { AutomateScreen } from "@/automate/automate-screen";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApp, type Screen } from "./app-state";
import { EmptyState } from "./ui";

export type TaskScreen = Extract<Screen, "inbox" | "today" | "project" | "bin">;
const TASK_SCREENS: ReadonlySet<Screen> = new Set<Screen>(["inbox", "today", "project", "bin"]);

export const isTaskScreen = (screen: Screen): screen is TaskScreen => TASK_SCREENS.has(screen);

type PrincipalTab = Exclude<Screen, TaskScreen | "tags" | "templates" | "stats" | "home" | "automate" | "alerts">;

/** The Calendar's sub-tabs: everything about the chosen principal's diary. */
export const PRINCIPAL_TABS: readonly { screen: PrincipalTab; label: string }[] = [
  { screen: "calendar", label: "Calendar" },
  { screen: "schedule", label: "Schedule Update" },
  { screen: "series", label: "Series" },
  { screen: "import", label: "Import" },
  { screen: "log", label: "Log" },
  { screen: "print", label: "Print" },
];

export const isPrincipalScreen = (screen: Screen): screen is PrincipalTab => PRINCIPAL_TABS.some((t) => t.screen === screen);

function PrincipalTabs({ screen }: { screen: PrincipalTab }) {
  const { go } = useApp();
  return (
    <Tabs value={screen} onValueChange={(next: unknown) => typeof next === "string" && isPrincipalScreen(next as Screen) && go(next as Screen)} className="pb-4">
      <TabsList variant="line" aria-label="Calendar">
        {PRINCIPAL_TABS.map((t) => <TabsTrigger key={t.screen} value={t.screen}>{t.label}</TabsTrigger>)}
      </TabsList>
    </Tabs>
  );
}

function PrincipalScreen({ screen, principalId }: { screen: PrincipalTab; principalId: string }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PrincipalTabs screen={screen} />
      <div className="min-h-0 flex-1"><PrincipalTabContent screen={screen} principalId={principalId} /></div>
    </div>
  );
}

function PrincipalTabContent({ screen, principalId }: { screen: PrincipalTab; principalId: string }) {
  if (screen === "import") return <ImportScreen />;
  if (screen === "log") return <LogScreen />;
  if (screen === "series") return <SeriesScreen />;
  if (screen === "print") return <PrintScreen key={principalId} principalId={principalId} />;
  if (screen === "schedule") return <ScheduleScreen key={principalId} principalId={principalId} />;
  return <CalendarScreen />;
}

export function ScreenContent() {
  const { screen, principalId } = useApp();
  if (isTaskScreen(screen)) return <TaskListScreen key={screen} list={screen} />;
  if (screen === "home") return <HomeScreen />;
  if (screen === "tags") return <TagsScreen />;
  if (screen === "templates") return <TemplatesScreen />;
  if (screen === "stats") return <StatsScreen />;
  if (screen === "alerts") return <AlertsScreen />;
  if (screen === "automate") return <AutomateScreen />;
  if (principalId === null) return <EmptyState title="No principals yet" body="Add them in the admin page." />;
  return <PrincipalScreen screen={screen} principalId={principalId} />;
}
