import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductPreview } from "@/components/landing/product-preview";

export function Hero() {
  return (
    <section className="lp-hero" aria-labelledby="hero-title">
      <div className="lp-aurora" aria-hidden="true"><i /><i /><i /></div>
      <div className="lp-grid-fade" aria-hidden="true" />
      <div className="lp-shell lp-hero-inner">
        <span className="lp-badge lp-in" style={{ "--i": 0 } as React.CSSProperties}><span className="lp-badge-new">Free</span> Every new account starts with a free trial <ArrowRight size={14} /></span>
        <h1 id="hero-title" className="lp-in" style={{ "--i": 1 } as React.CSSProperties}>Every call, from first ring to <em>follow&#8209;up.</em></h1>
        <p className="lp-lede lp-in" style={{ "--i": 2 } as React.CSSProperties}>VeilCall is the browser calling workspace for freelancers, agencies and small teams. Dial with a number you own, see the rate before you press call, and never lose the next step.</p>
        <div className="lp-cta-row lp-in" style={{ "--i": 3 } as React.CSSProperties}>
          <Button asChild size="lg" className="lp-btn lp-btn-primary lp-btn-lg lp-shine"><Link href="/sign-up">Start your free trial <ArrowRight size={18} /></Link></Button>
          <Button asChild size="lg" variant="outline" className="lp-btn lp-btn-secondary lp-btn-lg"><Link href="/console" prefetch={false}>Open console <ArrowUpRight size={18} /></Link></Button>
        </div>
        <p className="lp-fine lp-in" style={{ "--i": 4 } as React.CSSProperties}>UK · US · Canada · Australia &nbsp;·&nbsp; Bring your own number &nbsp;·&nbsp; No card for the trial</p>
        <div className="lp-in lp-showcase-wrap" style={{ "--i": 5 } as React.CSSProperties}><ProductPreview /></div>
      </div>
    </section>
  );
}
