import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/landing/brand-mark";
import { landingNav } from "@/components/landing/landing-nav";

export function SiteFooter() {
  return (
    <footer className="lp-footer">
      <div className="lp-shell">
        <div className="lp-footer-main">
          <div><BrandMark /><p>A calm place to make, review and follow up your calls.</p></div>
          <nav aria-label="Footer navigation">
            {landingNav.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
            <Link href="/sign-in">Sign in</Link>
          </nav>
        </div>
        <div className="lp-footer-bottom">
          <span>© {new Date().getFullYear()} VeilCode Studio. All rights reserved.</span>
          <a href="mailto:support@veilcode.studio">support@veilcode.studio</a>
          <Link href="https://veilcode.studio" target="_blank" rel="noopener noreferrer">VeilCode Studio <ArrowUpRight size={13} /></Link>
        </div>
      </div>
    </footer>
  );
}
