// The top bar: the sidebar toggle, the principal switch and the Calendar's
// sub-tabs; on the right the sync status, Needs action with its count, Add task
// (the primary button on the task screens, outline elsewhere so a screen keeps
// one primary of its own), light or dark, and the signed-in user, whose menu
// opens Alerts (OUT-86).
import { Plus } from "lucide-react";
import { HealthIndicator, useSession } from "@trellis/framework";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useApp } from "./app-state";
import { ThemeToggle } from "./theme";
import { useNeedsYou } from "./updates-data";
import { usePeople } from "./people";
import { isTaskScreen, PrincipalTabs } from "./screen-content";
import { PrincipalSwitch } from "./principal-switch";

function NeedsActionButton() {
  const { openPanel } = useApp();
  const count = useNeedsYou().badge;
  return (
    <Button variant="outline" size="sm" onClick={() => openPanel({ kind: "needs-action" })}>
      Needs action{" "}
      <Badge variant="outline" className="border-amber-500/60 font-mono text-amber-700 dark:text-amber-400">{count}</Badge>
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
