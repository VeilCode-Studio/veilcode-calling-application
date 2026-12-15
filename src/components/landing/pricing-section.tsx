import Link from "next/link";
import { ArrowRight, Check, Gift, Layers, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";

const plans = [
  {
    key: "trial", tone: "green", featured: true, icon: Gift, name: "Free trial", tag: "Every new account",
    price: "$0", unit: "no card needed",
    lead: "$1 of calling credit for 7 days, so you can hear VeilCall work before you spend anything.",
    points: ["Verify your own number", "Outbound UK and Australia calls", "Rate and maximum charge shown first", "Up to 3 minutes per trial call", "Never converts automatically"],
    cta: "Start your free trial",
  },
  {
    key: "workspace", tone: "blue", icon: Layers, name: "Workspace", tag: "Per operator",
    price: "$19.99", unit: "per operator / month",
    lead: "The full console for each person who calls, with no contract and no included minutes to lose.",
    points: ["Dialer, history, notes and ratings", "Contacts, do-not-call and follow-ups", "Email callback reminders", "Dashboard and call-cost review", "Cancel when you like"],
    cta: "Create your workspace",
  },
  {
    key: "credit", tone: "amber", icon: Wallet, name: "Calling credit", tag: "Pay as you go",
    price: "$10 · $25 · $50", unit: "top-ups, used as you call",
    lead: "Prepaid credit you top up when you need it. Nothing renews automatically.",
    points: ["Every call quoted before you dial", "Charged by connected time and attempt", "Compare quoted and final cost", "Secure hosted checkout", "Credit and plan are separate"],
    cta: "See it in the console",
  },
];

export function PricingSection() {
  return (
    <section id="pricing" className="lp-section lp-reveal" aria-labelledby="pricing-title">
      <div className="lp-shell">
        <div className="lp-section-head">
          <span className="lp-kicker">Pricing</span>
          <h2 id="pricing-title">Start free. <em>Pay only when you call.</em></h2>
          <p>Every new account gets a free trial. After that, a simple monthly plan per operator plus prepaid credit for the calls themselves.</p>
        </div>
        <div className="lp-price-grid">
          {plans.map(({ key, tone, featured, icon: Icon, name, tag, price, unit, lead, points, cta }) => (
            <article className={`lp-price${featured ? " lp-price-featured" : ""}`} data-tone={tone} key={key}>
              {featured && <span className="lp-price-ribbon">Start here</span>}
              <div className="lp-price-top">
                <span className="lp-tile" data-tone={tone}><Icon size={22} strokeWidth={1.8} /></span>
                <div><h3>{name}</h3><small>{tag}</small></div>
              </div>
              <div className="lp-price-amount"><strong>{price}</strong><span>{unit}</span></div>
              <p className="lp-price-lead">{lead}</p>
              <ul>{points.map((point) => <li key={point}><span><Check size={13} strokeWidth={3} /></span>{point}</li>)}</ul>
              <Button asChild size="lg" variant={featured ? "default" : "outline"} className={`lp-btn lp-btn-lg lp-price-cta ${featured ? "lp-btn-primary lp-shine" : "lp-btn-secondary"}`}>
                <Link href="/sign-up">{cta} <ArrowRight size={17} /></Link>
              </Button>
            </article>
          ))}
        </div>
        <p className="lp-price-note">Calling rates depend on the destination and are shown as a quote, with the maximum charge, before every call. The free trial covers outbound UK and Australia routes. Trial credit expires after 7 days and cannot be converted to cash.</p>
      </div>
    </section>
  );
}
