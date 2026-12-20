import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CATEGORY_LABELS, cap } from "@/lib/format";
import type { Address, Business, Hours } from "@/types";
import { Field, Group, RegenerateButton } from "./common";
import type { TabProps } from "./common";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const phoneOk = (v: string | null) => !v || /^[6-9]\d{9}$/.test(v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""));

export function BusinessTab({ draft, update }: TabProps) {
  const b = draft.business;
  const setB = (patch: Partial<Business>) => update((w) => ({ ...w, business: { ...w.business, ...patch } }));
  const setA = (patch: Partial<Address>) => setB({ address: { ...b.address, ...patch } });
  const setH = (patch: Partial<Hours>) => update((w) => ({ ...w, hours: { ...w.hours, ...patch } }));
  const nul = (v: string) => (v.trim() ? v : null);

  return (
    <div className="space-y-4">
      <Group title="Shop details">
        <label className="flex items-center justify-between gap-4 rounded-xl border p-3" htmlFor="b-store-open"><span><span className="block text-sm font-medium">Accepting orders</span><span className="text-xs text-muted-foreground">Close the storefront temporarily without hiding products.</span></span><Switch id="b-store-open" checked={b.store_open !== false} onCheckedChange={(checked) => setB({ store_open: checked })} data-testid="editor-store-open-switch" /></label>
        <Field label="Business name" htmlFor="b-name">
          <Input id="b-name" value={b.name} onChange={(e) => setB({ name: e.target.value })} data-testid="editor-business-name-input" />
        </Field>
        <Field label="Business type">
          <Select value={b.category} onValueChange={(v: string) => setB({ category: v })}>
            <SelectTrigger className="w-full" data-testid="editor-category-select"><SelectValue>{(v) => CATEGORY_LABELS[v as string] ?? (v as string)}</SelectValue></SelectTrigger>
            <SelectContent>{Object.entries(CATEGORY_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Short description" htmlFor="b-desc" hint="One line shown on your site and in search results.">
          <Textarea id="b-desc" rows={2} value={b.description ?? ""} onChange={(e) => setB({ description: nul(e.target.value) })} data-testid="editor-description-input" />
        </Field>
        <div className="flex justify-end"><RegenerateButton websiteId={draft.id} section="about" update={update} label="Improve description & about" /></div>
      </Group>

      <Group title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone (10 digits)" htmlFor="b-phone" hint={phoneOk(b.phone) ? undefined : "Enter a valid Indian mobile number"}>
            <Input id="b-phone" inputMode="tel" value={b.phone ?? ""} onChange={(e) => setB({ phone: nul(e.target.value) })} aria-invalid={!phoneOk(b.phone)} data-testid="editor-phone-input" />
          </Field>
          <Field label="WhatsApp number" htmlFor="b-wa" hint={phoneOk(b.whatsapp) ? "Turns on the WhatsApp buttons." : "Enter a valid Indian mobile number"}>
            <Input id="b-wa" inputMode="tel" value={b.whatsapp ?? ""} onChange={(e) => setB({ whatsapp: nul(e.target.value) })} aria-invalid={!phoneOk(b.whatsapp)} data-testid="editor-whatsapp-input" />
          </Field>
        </div>
        <Field label="Email (optional, shown publicly)" htmlFor="b-email">
          <Input id="b-email" type="email" value={b.email ?? ""} onChange={(e) => setB({ email: nul(e.target.value) })} data-testid="editor-email-input" />
        </Field>
      </Group>

      <Group title="Address">
        <Field label="Shop address" htmlFor="b-line">
          <Input id="b-line" value={b.address.line ?? ""} onChange={(e) => setA({ line: nul(e.target.value) })} placeholder="Shop no., street, area" data-testid="editor-address-input" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="City" htmlFor="b-city"><Input id="b-city" value={b.address.city ?? ""} onChange={(e) => setA({ city: nul(e.target.value) })} data-testid="editor-city-input" /></Field>
          <Field label="State" htmlFor="b-state"><Input id="b-state" value={b.address.state ?? ""} onChange={(e) => setA({ state: nul(e.target.value) })} data-testid="editor-state-input" /></Field>
          <Field label="PIN code" htmlFor="b-pin"><Input id="b-pin" inputMode="numeric" maxLength={6} value={b.address.pincode ?? ""} onChange={(e) => setA({ pincode: nul(e.target.value.replace(/\D/g, "")) })} data-testid="editor-pincode-input" /></Field>
        </div>
      </Group>

      <Group title="Opening hours">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Opens at" htmlFor="h-open"><Input id="h-open" type="time" value={draft.hours.open ?? ""} onChange={(e) => setH({ open: nul(e.target.value) })} data-testid="editor-hours-open-input" /></Field>
          <Field label="Closes at" htmlFor="h-close"><Input id="h-close" type="time" value={draft.hours.close ?? ""} onChange={(e) => setH({ close: nul(e.target.value) })} data-testid="editor-hours-close-input" /></Field>
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Weekly closed days</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {DAYS.map((d) => (
              <label key={d} className="flex items-center gap-1.5 text-sm">
                <Checkbox checked={draft.hours.holidays.includes(d)} data-testid={`editor-holiday-${d}`}
                  onCheckedChange={(c) => setH({ holidays: c ? [...draft.hours.holidays, d] : draft.hours.holidays.filter((x) => x !== d) })} />
                {cap(d).slice(0, 3)}
              </label>
            ))}
          </div>
        </fieldset>
      </Group>
    </div>
  );
}

export function ContentTab({ draft, update }: TabProps) {
  const c = draft.content;
  const setC = (k: keyof typeof c, v: string) => update((w) => ({ ...w, content: { ...w.content, [k]: v } }));
  const setS = (k: "title" | "description", v: string) => update((w) => ({ ...w, seo: { ...w.seo, [k]: v } }));
  return (
    <div className="space-y-4">
      <Group title="Hero" action={<RegenerateButton websiteId={draft.id} section="hero" update={update} />}>
        <Field label="Heading" htmlFor="c-hero"><Input id="c-hero" maxLength={120} value={c.hero_heading} onChange={(e) => setC("hero_heading", e.target.value)} data-testid="editor-hero-heading-input" /></Field>
        <Field label="Tagline" htmlFor="c-tag"><Input id="c-tag" maxLength={200} value={c.tagline} onChange={(e) => setC("tagline", e.target.value)} data-testid="editor-tagline-input" /></Field>
      </Group>
      <Group title="About" action={<RegenerateButton websiteId={draft.id} section="about" update={update} />}>
        <Textarea rows={4} maxLength={1200} value={c.about} onChange={(e) => setC("about", e.target.value)} aria-label="About text" data-testid="editor-about-input" />
      </Group>
      <Group title="Special offer">
        <Field label="Offer text" htmlFor="c-offer" hint="Shown when the 'Offers' section is turned on in Design.">
          <Input id="c-offer" maxLength={200} value={c.offer_text} onChange={(e) => setC("offer_text", e.target.value)} data-testid="editor-offer-input" />
        </Field>
      </Group>
      <Group title="Contact section" action={<RegenerateButton websiteId={draft.id} section="contact" update={update} />}>
        <Field label="Contact message" htmlFor="c-contact"><Textarea id="c-contact" rows={2} maxLength={300} value={c.contact_text} onChange={(e) => setC("contact_text", e.target.value)} data-testid="editor-contact-text-input" /></Field>
        <Field label="Button label" htmlFor="c-cta"><Input id="c-cta" maxLength={40} value={c.cta_label} onChange={(e) => setC("cta_label", e.target.value)} data-testid="editor-cta-input" /></Field>
      </Group>
      <Group title="Search & sharing (SEO)" action={<RegenerateButton websiteId={draft.id} section="seo" update={update} />}>
        <Field label={`Title (${draft.seo.title.length}/70)`} htmlFor="s-title"><Input id="s-title" maxLength={70} value={draft.seo.title} onChange={(e) => setS("title", e.target.value)} data-testid="editor-seo-title-input" /></Field>
        <Field label={`Description (${draft.seo.description.length}/170)`} htmlFor="s-desc" hint="Used by search engines and link previews. It helps, but no tool can guarantee rankings.">
          <Textarea id="s-desc" rows={2} maxLength={170} value={draft.seo.description} onChange={(e) => setS("description", e.target.value)} data-testid="editor-seo-description-input" />
        </Field>
      </Group>
    </div>
  );
}
