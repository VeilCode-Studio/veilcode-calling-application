import Link from "next/link";
import { SignedIn, SignedOut, UserButton } from "@clerk/nextjs";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/landing/brand-mark";
import { MobileMenu } from "@/components/landing/mobile-menu";
import { landingNav } from "@/components/landing/landing-nav";

export function SiteHeader() {
  return (
    <header className="lp-header">
      <div className="lp-shell">
        <div className="lp-header-inner">
          <BrandMark />
          <nav className="lp-nav" aria-label="Main navigation">
            {landingNav.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
          </nav>
          <div className="lp-header-actions">
            <SignedOut><Link href="/sign-in" className="lp-signin">Sign in</Link></SignedOut>
            <Button asChild size="lg" className="lp-btn lp-btn-primary lp-header-cta">
              <Link href="/console" prefetch={false}>Open console <ArrowUpRight size={16} /></Link>
            </Button>
            <SignedIn><UserButton /></SignedIn>
            <MobileMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
