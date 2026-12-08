// The global principal switch in the top bar: nothing for one principal, a
// dropdown for more. Each principal shows as its code.
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApp } from "./app-state";
import { useActivePrincipals, type Principal } from "./principals";

const LABEL = "Principal";
/** The chosen principal in the theme's primary colours, so it stands out from the rest. */
export const SELECTED = "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground";

interface SwitchProps {
  principals: readonly Principal[];
  value: string | null;
  onChange: (id: string) => void;
}

function Picker({ principals, value, onChange }: SwitchProps) {
  const items = principals.map((p) => ({ value: p.id, label: p.code ?? p.id }));
  return (
    <Select items={items} value={value} onValueChange={(next: unknown) => typeof next === "string" && onChange(next)}>
      <SelectTrigger aria-label={LABEL} size="sm" className="border-0 font-mono text-xs font-semibold uppercase">
        <span aria-hidden className="size-2 shrink-0 bg-primary" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function PrincipalSwitch() {
  const { principalId, choosePrincipal } = useApp();
  const principals = useActivePrincipals();
  if (principals.length < 2) return null;
  return <Picker principals={principals} value={principalId} onChange={choosePrincipal} />;
}
