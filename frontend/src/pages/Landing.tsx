import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight, Check, Globe, Languages, LayoutTemplate, MessageCircle, Mic, Pencil, QrCode, Search, ShieldCheck, Smartphone, Sparkles,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Logo } from "@/components/Logo";
import Storefront from "@/components/storefront/Storefront";
import { SAMPLES, SAMPLE_SCRIPTS } from "@/lib/samples";
import { TEMPLATE_LABELS } from "@/lib/format";
import { useMe } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { TemplateName } from "@/types";

const STEPS = [
  { icon: Mic, title: "Speak or type", body: "Describe your shop in English, Hindi or Hinglish — like you'd explain it to a new customer." },
  { icon: Sparkles, title: "Add products together", body: "After the shop basics, choose how many products to list and fill a separate price, unit, category, photo and description row for each." },
  { icon: LayoutTemplate, title: "Get a matching design", body: "A template built for your type of shop is chosen and filled in. Change anything in the editor." },
  { icon: QrCode, title: "Publish & share", body: "Get a public link, a WhatsApp button and a QR code to print for your counter." },
];
const CATEGORIES = ["Grocery / Kirana", "Electronics & Mobiles", "Clothing & Boutiques", "Bakery & Sweets", "Stationery", "Hardware", "Gift shops", "Mobile accessories", "Medical / General store"];
const FEATURES = [
  { icon: Languages, title: "Hindi, English, Hinglish", body: "Speak naturally. Shop and product names are kept exactly as you say them." },
  { icon: ShieldCheck, title: "Your details stay yours", body: "Set each product's own price and selling unit. Voice2Store doesn't invent prices, photos or shop details." },
  { icon: MessageCircle, title: "WhatsApp button", body: "Every product gets an 'Order on WhatsApp' link with a pre-filled message." },
  { icon: QrCode, title: "Printable QR code", body: "Download a QR code for your published site and stick it at your counter." },
  { icon: Smartphone, title: "Phone-first preview", body: "Check exactly how your site looks on a phone before you publish." },
  { icon: Search, title: "Local SEO basics", body: "Search title, description and business details are added for you. Rankings are never guaranteed." },
];
const FAQ = [
  ["Do I need to know coding?", "No. You talk or type about your shop and edit with simple forms. There is no code to touch."],
  ["Does voice input work in Hindi?", "Yes, in browsers that support speech recognition (Chrome and Edge work best). You can always correct the transcript or type instead."],
  ["Will the AI invent information about my shop?", "No. If you didn't mention your address or a price, it stays empty and you're asked about it. You can skip optional questions."],
  ["How do I add my products?", "Choose how many items to start with, then fill one row per item. Each row has separate name, price, unit, category, description and photo fields. Photos can also be added later in the editor."],
  ["Can customers pay online?", "Not yet. Voice2Store creates a storefront and discovery website. Customers contact you by phone or WhatsApp."],
  ["Can I change the website later?", "Yes. Edit text, colours, template, timings and products anytime. Changes appear on your public link after you save."],
];

function DemoPanel() {
  const [active, setActive] = useState<TemplateName>("electronics");
  const script = SAMPLE_SCRIPTS.find((s) => s.id === active)!;
  return (
    <div className="demo-panel relative min-w-0 rounded-3xl border border-slate-800 bg-studio p-4 text-slate-100 shadow-2xl shadow-slate-900/20 sm:p-5" data-testid="landing-demo">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sample shop descriptions">
        {SAMPLE_SCRIPTS.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={active === s.id} onClick={() => setActive(s.id)} data-testid={`landing-demo-tab-${s.id}`}
            className={cn("rounded-full px-3 py-1 text-xs font-medium transition-colors", active === s.id ? "bg-brand text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700")}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex gap-3">
        <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-brand">
          <span className="absolute inset-0 animate-mic-ring rounded-full bg-brand" aria-hidden />
          <Mic className="relative size-4" />
        </span>
        <motion.p key={active} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-sm leading-relaxed text-slate-300" data-testid="landing-demo-transcript">
          <span className="mr-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">Sample · {script.lang}</span>
          "{script.text}"
        </motion.p>
      </div>
      <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
        <ArrowRight className="size-3.5" /> Template chosen: <span className="font-semibold text-emerald-200">{TEMPLATE_LABELS[active]}</span>
      </div>
      <div key={active} className="mt-3 h-[340px] overflow-auto rounded-xl border border-slate-700 bg-white" aria-label="Example storefront preview">
        <Storefront data={SAMPLES[active]} />
      </div>
      <p className="mt-2 text-center text-xs text-slate-300">Example output with sample data — not a real shop.</p>
    </div>
  );
}

export default function Landing() {
  const { data: me } = useMe();
  const [showcase, setShowcase] = useState<TemplateName>("grocery");
  const ctaTo = me ? "/builder" : "/register";

  return (
    <div className="landing min-h-screen bg-background">
      <div aria-hidden="true" className="reading-progress" />
      <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-2 py-2 lg:gap-6 px-4">
          <Link to="/" data-testid="landing-logo"><Logo /></Link>
          <nav className="hidden gap-6 text-sm text-muted-foreground lg:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#templates" className="hover:text-foreground">Templates</a>
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#pricing" className="hover:text-foreground">Pricing</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/stores" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="landing-stores-link">Browse stores</Link>
            <Link to="/stores" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="landing-customer-orders-link">My orders</Link>
            {me ? (
              <Link to="/dashboard" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="landing-dashboard-link">Dashboard</Link>
            ) : (
              <Link to="/login" className={buttonVariants({ variant: "ghost", size: "sm" })} data-testid="landing-login-link">Log in</Link>
            )}
            <Link to={ctaTo} className={cn(buttonVariants({ size: "sm" }), "bg-brand text-white hover:bg-brand/90")} data-testid="landing-nav-cta"><span className="sm:hidden">Create</span><span className="hidden sm:inline">Create My Website</span></Link>
          </div>
        </div>
      </header>

      <section className="intro mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 lg:grid-cols-[1.05fr_1fr] lg:py-24">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border bg-white px-3 py-1 text-xs font-medium text-muted-foreground">
            <Globe className="size-3.5 text-brand" /> Built for Indian small shops
          </p>
          <h1 className="mt-6 font-extrabold leading-[1.06] tracking-[-0.055em] text-studio" data-testid="landing-headline">
            Your voice.<br /><span className="text-brand">Your storefront.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Describe your shop in English, Hindi or Hinglish. Speak or type to create a
            website with your products, opening hours and WhatsApp ordering.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={ctaTo} className={cn(buttonVariants({ size: "lg" }), "h-12 bg-brand px-6 text-base text-white hover:bg-brand/90")} data-testid="landing-hero-cta">
              <Mic className="size-4" /> Create My Website
            </Link>
            <a href="#how" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 px-6 text-base")} data-testid="landing-how-cta">See How It Works</a>
          </div>
          <ul className="mt-8 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            {["No coding or design skills needed", "Prices in ₹, Indian phone numbers", "Free to try during the beta", "Edit everything before publishing"].map((t) => (
              <li key={t} className="flex items-center gap-2"><Check className="size-4 text-green-600" />{t}</li>
            ))}
          </ul>
        </div>
        <DemoPanel />
      </section>

      <section id="how" className="border-y bg-white py-20">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="max-w-xl text-3xl font-bold sm:text-4xl">From a 1-minute description to a live website</h2>
          <ol className="mt-12 grid gap-6 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className={cn("step-card relative rounded-2xl border p-6", i === 0 && "bg-accent")} data-testid={`landing-step-${i + 1}`}>
                <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                <s.icon className="mt-3 size-6 text-brand" />
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
          <h2 className="shrink-0 text-2xl font-bold lg:w-72">Made for the shops on your street</h2>
          <ul className="flex flex-wrap gap-2" data-testid="landing-categories">
            {CATEGORIES.map((c) => <li key={c} className="rounded-full border bg-white px-4 py-2 text-sm">{c}</li>)}
          </ul>
        </div>
      </section>

      <section id="templates" className="bg-studio py-20 text-white">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h2 className="text-3xl font-bold sm:text-4xl">Four designs, four personalities</h2>
              <p className="mt-2 max-w-xl text-slate-400">Each template has its own layout and typography — not just a colour swap. These are examples with sample data.</p>
            </div>
            <div className="flex flex-wrap gap-2" role="tablist">
              {(Object.keys(SAMPLES) as TemplateName[]).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={showcase === t} onClick={() => setShowcase(t)} data-testid={`landing-template-tab-${t}`}
                  className={cn("rounded-full border px-4 py-2 text-sm transition-colors", showcase === t ? "border-white bg-white text-slate-900" : "border-slate-700 text-slate-300 hover:border-slate-500")}>
                  {TEMPLATE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-10 overflow-hidden rounded-2xl border border-slate-700 bg-slate-800 shadow-2xl">
            <div className="flex items-center gap-1.5 border-b border-slate-700 px-4 py-2.5">
              <span className="size-2.5 rounded-full bg-slate-600" /><span className="size-2.5 rounded-full bg-slate-600" /><span className="size-2.5 rounded-full bg-slate-600" />
              <span className="ml-3 rounded bg-slate-900 px-3 py-0.5 font-mono text-xs text-slate-400">voice2store/s/example-{showcase}</span>
            </div>
            <div className="h-[560px] overflow-auto bg-white" data-testid="landing-template-preview"><Storefront data={SAMPLES[showcase]} /></div>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-4 py-20">
        <h2 className="max-w-lg text-3xl font-bold sm:text-4xl">Everything a small shop actually needs online</h2>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature-card rounded-2xl border bg-white p-6">
              <f.icon className="size-5 text-brand" />
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="border-y bg-white py-20">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-3xl font-bold sm:text-4xl">Simple pricing</h2>
          <p className="mt-2 text-muted-foreground">Informational only — Voice2Store is free during the beta. No payment is collected.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-[1fr_1fr_0.8fr]">
            <div className="rounded-2xl border-2 border-slate-900 p-6" data-testid="pricing-free">
              <p className="font-semibold">Starter</p>
              <p className="mt-2 text-4xl font-extrabold">₹0</p>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                {["1 published storefront", "Up to 200 products", "WhatsApp button & QR code", "voice2store/s/your-shop link"].map((t) => <li key={t} className="flex gap-2"><Check className="size-4 text-green-600" />{t}</li>)}
              </ul>
            </div>
            <div className="rounded-2xl border p-6" data-testid="pricing-pro">
              <p className="font-semibold">Growth <span className="ml-1 rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">Planned</span></p>
              <p className="mt-2 text-4xl font-extrabold">₹199<span className="text-base font-medium text-muted-foreground">/month</span></p>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                {["Custom domain", "Multiple storefronts", "Visitor insights", "Priority support"].map((t) => <li key={t} className="flex gap-2"><Check className="size-4 text-slate-400" />{t}</li>)}
              </ul>
            </div>
            <div className="flex flex-col justify-center rounded-2xl bg-accent p-6">
              <p className="font-heading text-xl font-bold">Ready in about 3 minutes.</p>
              <Link to={ctaTo} className={cn(buttonVariants(), "mt-4 w-fit bg-brand text-white hover:bg-brand/90")} data-testid="pricing-cta">Create My Website</Link>
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto grid max-w-7xl gap-10 px-4 py-20 lg:grid-cols-[0.8fr_1.2fr]">
        <h2 className="text-3xl font-bold sm:text-4xl">Questions shop owners ask</h2>
        <Accordion className="rounded-2xl border bg-white px-4" data-testid="landing-faq">
          {FAQ.map(([q, a], i) => (
            <AccordionItem key={q} value={`q${i}`}>
              <AccordionTrigger data-testid={`faq-question-${i}`}>{q}</AccordionTrigger>
              <AccordionContent><p className="text-muted-foreground">{a}</p></AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <footer className="bg-studio py-12 text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-8 px-4">
          <div><Logo dark /><p className="mt-3 max-w-xs text-sm">AI voice-to-website builder for small retail businesses in India.</p></div>
          <div className="flex gap-12 text-sm">
            <ul className="space-y-2"><li><a href="#how" className="hover:text-white">How it works</a></li><li><a href="#templates" className="hover:text-white">Templates</a></li><li><a href="#faq" className="hover:text-white">FAQ</a></li></ul>
            <ul className="space-y-2"><li><Link to="/register" className="hover:text-white">Create account</Link></li><li><Link to="/login" className="hover:text-white">Log in</Link></li></ul>
          </div>
          <p className="w-full border-t border-slate-800 pt-6 text-xs">© {new Date().getFullYear()} Voice2Store · <Pencil className="inline size-3" /> A portfolio project</p>
        </div>
      </footer>
    </div>
  );
}
