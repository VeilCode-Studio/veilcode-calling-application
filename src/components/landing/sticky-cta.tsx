import Link from "next/link";
import { ArrowRight } from "lucide-react";

// Mobile-only bar that appears after the hero (CSS scroll timeline; hidden where unsupported).
export function StickyCta() {
  return (
    <div className="lp-sticky-cta">
      <div><strong>Free trial</strong><small>$1 credit · no card</small></div>
      <Link href="/sign-up">Start free <ArrowRight size={16} /></Link>
    </div>
  );
}
