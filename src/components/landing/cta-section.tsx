import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CtaSection() {
  return (
    <section className="lp-cta-section lp-reveal" aria-labelledby="cta-title">
      <div className="lp-shell">
        <div className="lp-cta-card">
          <div className="lp-aurora lp-aurora-soft" aria-hidden="true"><i /><i /><i /></div>
          <div className="lp-cta-body">
            <h2 id="cta-title">Make your next call <em>count.</em></h2>
            <p>Start with a free trial. Verify your number, hear the quote, and place your first call without a card.</p>
            <div className="lp-cta-actions">
              <Button asChild size="lg" className="lp-btn lp-btn-primary lp-btn-lg lp-shine"><Link href="/sign-up">Start your free trial <ArrowRight size={18} /></Link></Button>
              <Link href="/sign-in" className="lp-cta-link">Already have an account? Sign in</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
