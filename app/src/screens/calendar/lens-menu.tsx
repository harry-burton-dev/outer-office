// The lens toggle on the diary toolbar: a menu tabbed by data category, with
// the lenses in each. Picking the lens that is on turns it off. The first tab,
// Colour, picks the base colour scheme, of which one is always set.
import { useState } from "react";
import { EyeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApp } from "@/app/app-state";
import { LENS_CATEGORIES, LENSES, lensById, type LensCategory } from "@/domain/lenses";
import { SCHEMES, type SchemeId } from "@/domain/schemes";

type Tab = "Colour" | LensCategory;

export interface LensMenuProps {
  /** The lens that is on, or null for none. */
  value: string | null;
  onChange(id: string | null): void;
}

export function LensMenu({ value, onChange }: LensMenuProps) {
  const on = lensById(value);
  const { scheme, setScheme } = useApp();
  const [tab, setTab] = useState<Tab>(on?.category ?? "Colour");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant={on ? "secondary" : "outline"} size="sm" aria-label={on ? `Lens: ${on.name}` : "Lens"} />}>
        <EyeIcon />
        {on ? on.name : "Lens"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-96">
        <Tabs value={tab} onValueChange={(next: Tab) => setTab(next)}>
          <TabsList className="w-full">
            <TabsTrigger value="Colour">Colour</TabsTrigger>
            {LENS_CATEGORIES.map((category) => (
              <TabsTrigger key={category} value={category}>{category}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {tab === "Colour" ? (
          <DropdownMenuRadioGroup value={scheme} onValueChange={(id: SchemeId) => setScheme(id)}>
            {SCHEMES.map((s) => (
              <DropdownMenuRadioItem key={s.id} value={s.id} className="items-start">
                <span className="flex flex-col">
                  <span>{s.name}</span>
                  <span className="text-xs text-muted-foreground">{s.hint}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
        <DropdownMenuRadioGroup value={value ?? ""} onValueChange={(id: string) => onChange(id === value ? null : id)}>
          {LENSES.filter((lens) => lens.category === tab).map((lens) => (
            <DropdownMenuRadioItem key={lens.id} value={lens.id} onClick={() => lens.id === value && onChange(null)} className="items-start">
              <span className="flex flex-col">
                <span>{lens.name}</span>
                <span className="text-xs text-muted-foreground">{lens.hint}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        )}
        {on && (
          <Button variant="ghost" size="sm" className="mt-1 w-full justify-start" onClick={() => onChange(null)}>
            Turn the lens off
          </Button>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
