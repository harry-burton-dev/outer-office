// The diary toolbar's Filter: options in groups, ticked on and off. Options in
// one group widen what shows; groups narrow each other.
import { FunnelIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FILTER_GROUPS, type FilterOption } from "./filter-model";

export interface FilterMenuProps {
  options: readonly FilterOption[];
  chosen: ReadonlySet<string>;
  onChange(chosen: ReadonlySet<string>): void;
}

export function FilterMenu({ options, chosen, onChange }: FilterMenuProps) {
  const count = options.filter((o) => chosen.has(o.key)).length;
  const toggle = (key: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(key);
    else next.delete(key);
    onChange(next);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant={count ? "secondary" : "outline"} size="sm" aria-label={count ? `Filter, ${count} on` : "Filter"} />}>
        <FunnelIcon />
        Filter
        {count > 0 && <Badge variant="outline" className="font-mono">{count}</Badge>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] w-60 overflow-y-auto">
        {FILTER_GROUPS.map(({ group, label }, i) => {
          const items = options.filter((o) => o.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group}>
              {i > 0 && <DropdownMenuSeparator />}
              <DropdownMenuGroup>
                <DropdownMenuLabel>{label}</DropdownMenuLabel>
                {items.map((o) => (
                  <DropdownMenuCheckboxItem key={o.key} checked={chosen.has(o.key)} onCheckedChange={(on: boolean) => toggle(o.key, on)} closeOnClick={false}>
                    {o.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </div>
          );
        })}
        {count > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onChange(new Set())}>Clear the filter</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
