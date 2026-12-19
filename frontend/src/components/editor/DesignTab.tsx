import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TEMPLATE_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SectionType, TemplateName } from "@/types";
import { Field, Group, RegenerateButton } from "./common";
import type { TabProps } from "./common";

const SECTION_LABELS: Record<SectionType, string> = {
  hero: "Hero banner", about: "About", offers: "Special offers", products: "Products", hours: "Opening hours", location: "Location", contact: "Contact",
};
const TEMPLATE_DESC: Record<TemplateName, string> = {
  electronics: "Dark, technical, dense product grid",
  grocery: "Fresh green, list-style products, timing bar",
  clothing: "Editorial serif, lookbook portraits",
  bakery: "Warm cream, menu board with prices",
};
const SWATCH: Record<TemplateName, string> = { electronics: "bg-[#0B1120]", grocery: "bg-[#E3EEE4]", clothing: "bg-[#FAF7F2]", bakery: "bg-[#FEF3C7]" };
const HEX = /^#[0-9a-fA-F]{6}$/;

export function DesignTab({ draft, update }: TabProps) {
  const move = (i: number, dir: -1 | 1) => update((w) => {
    const s = [...w.sections];
    const j = i + dir;
    if (j < 0 || j >= s.length) return w;
    [s[i], s[j]] = [s[j], s[i]];
    return { ...w, sections: s };
  });
  const setColor = (k: "primary_color" | "accent_color", v: string) => update((w) => ({ ...w, theme: { ...w.theme, [k]: v } }));

  return (
    <div className="space-y-4">
      <Group title="Template">
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Template">
          {(Object.keys(TEMPLATE_LABELS) as TemplateName[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={draft.template === t} onClick={() => update((w) => ({ ...w, template: t }))} data-testid={`editor-template-${t}`}
              className={cn("rounded-xl border-2 p-2 text-left transition-[border-color,box-shadow]", draft.template === t ? "border-brand shadow-md shadow-orange-500/10" : "border-transparent bg-slate-50 hover:border-slate-200")}>
              <span className={cn("block h-12 rounded-lg border", SWATCH[t])} />
              <span className="mt-2 block text-sm font-semibold">{TEMPLATE_LABELS[t]}</span>
              <span className="block text-xs text-muted-foreground">{TEMPLATE_DESC[t]}</span>
            </button>
          ))}
        </div>
      </Group>

      <Group title="Colours" action={<RegenerateButton websiteId={draft.id} section="theme" update={update} label="Suggest colours" />}>
        <div className="grid grid-cols-2 gap-4">
          {(["primary_color", "accent_color"] as const).map((k) => (
            <Field key={k} label={k === "primary_color" ? "Main colour" : "Accent colour"} htmlFor={`col-${k}`} hint={HEX.test(draft.theme[k]) ? undefined : "Use a hex value like #2563EB"}>
              <div className="flex items-center gap-2">
                <input type="color" aria-label={`${k} picker`} value={HEX.test(draft.theme[k]) ? draft.theme[k] : "#000000"} onChange={(e) => setColor(k, e.target.value.toUpperCase())}
                  className="h-9 w-11 cursor-pointer rounded-md border bg-white p-1" data-testid={`editor-${k}-picker`} />
                <Input id={`col-${k}`} value={draft.theme[k]} onChange={(e) => setColor(k, e.target.value)} className="font-mono" data-testid={`editor-${k}-input`} />
              </div>
            </Field>
          ))}
        </div>
      </Group>

      <Group title="Sections — show, hide and reorder">
        <ul className="divide-y rounded-lg border">
          {draft.sections.map((s, i) => (
            <li key={s.type} className="flex items-center gap-2 px-3 py-2" data-testid={`editor-section-${s.type}`}>
              <Switch checked={s.visible} aria-label={`Show ${SECTION_LABELS[s.type]}`} data-testid={`editor-section-${s.type}-toggle`}
                onCheckedChange={(v: boolean) => update((w) => ({ ...w, sections: w.sections.map((x) => (x.type === s.type ? { ...x, visible: v } : x)) }))} />
              <span className={cn("flex-1 text-sm", !s.visible && "text-muted-foreground line-through")}>{SECTION_LABELS[s.type]}</span>
              <Button type="button" size="icon-xs" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${SECTION_LABELS[s.type]} up`} data-testid={`editor-section-${s.type}-up`}><ArrowUp className="size-3.5" /></Button>
              <Button type="button" size="icon-xs" variant="ghost" disabled={i === draft.sections.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${SECTION_LABELS[s.type]} down`} data-testid={`editor-section-${s.type}-down`}><ArrowDown className="size-3.5" /></Button>
            </li>
          ))}
        </ul>
      </Group>
    </div>
  );
}
