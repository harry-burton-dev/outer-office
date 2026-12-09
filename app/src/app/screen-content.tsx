// The content area: the current screen, or the no-principals empty state for
// the screens that follow the principal switch.
import { CalendarScreen } from "@/screens/calendar-screen";
import { Triage } from "@/screens/calendar/triage";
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
import { useApp } from "./app-state";
import { isTaskScreen, type PrincipalTab } from "./screens";
import { EmptyState } from "./ui";

function PrincipalScreen({ screen, principalId }: { screen: PrincipalTab; principalId: string }) {
  return (
    <div className="h-full min-h-0"><PrincipalTabContent screen={screen} principalId={principalId} /></div>
  );
}

function PrincipalTabContent({ screen, principalId }: { screen: PrincipalTab; principalId: string }) {
  if (screen === "import") return <ImportScreen />;
  if (screen === "log") return <LogScreen />;
  if (screen === "series") return <SeriesScreen />;
  if (screen === "print") return <PrintScreen key={principalId} principalId={principalId} />;
  if (screen === "triage") return <><h1 className="sr-only">Triage</h1><Triage key={principalId} principalId={principalId} /></>;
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
