// The top bar: the sidebar toggle, the principal switch and the Calendar's
// sub-tabs; on the right the sync status, Needs action with its count, Add task
// (the primary button on the task screens, outline elsewhere so a screen keeps
// one primary of its own), light or dark, and the signed-in user, whose menu
// opens Alerts (OUT-86).
import { Plus } from "lucide-react";
import { HealthIndicator, useSession } from "@trellis/framework";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApp } from "./app-state";
import { CountBadge } from "./ui";
import { ThemeToggle } from "./theme";
import { useNeedsYou } from "./updates-data";
import { usePeople } from "./people";
import { isPrincipalScreen, isTaskScreen, PRINCIPAL_TABS, type Screen } from "./screens";
import { PrincipalSwitch } from "./principal-switch";

/** The Calendar's sub-tabs, in the top bar; none is chosen on the other screens. */
function PrincipalTabs() {
  const { screen, go } = useApp();
  return (
    <Tabs value={isPrincipalScreen(screen) ? screen : null} onValueChange={(next: unknown) => typeof next === "string" && isPrincipalScreen(next as Screen) && go(next as Screen)}>
      <TabsList variant="line" aria-label="Calendar">
        {PRINCIPAL_TABS.map((t) => <TabsTrigger key={t.screen} value={t.screen}>{t.label}</TabsTrigger>)}
      </TabsList>
    </Tabs>
  );
}

function NeedsActionButton() {
  const { openPanel } = useApp();
  const count = useNeedsYou().badge;
  return (
    <Button variant="outline" size="sm" onClick={() => openPanel({ kind: "needs-action" })}>
      Needs action{" "}
      <CountBadge count={count} className="border-warning/60 text-warning" />
    </Button>
  );
}

export function TopBar() {
  const { isViewer, openQuickAdd, screen, go, principalId } = useApp();
  const { user } = useSession();
  const people = usePeople();
  const name = people.list.some((u) => u.id === user.id) ? people.nameOf(user.id) : user.name;
  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b px-2 print:hidden">
      <SidebarTrigger />
      <PrincipalSwitch />
      {principalId !== null && <PrincipalTabs />}
      <div className="ml-auto flex min-w-0 items-center gap-2">
        <HealthIndicator compact />
        <NeedsActionButton />
        {isViewer ? (
          <span className="text-sm text-muted-foreground">Read-only view</span>
        ) : (
          <Button variant={isTaskScreen(screen) ? "default" : "outline"} size="sm" onClick={openQuickAdd} aria-keyshortcuts="Q">
            <Plus aria-hidden />
            Add task
          </Button>
        )}
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="max-w-48 truncate" />}>{name}</DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => go("alerts")}>Alerts</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
