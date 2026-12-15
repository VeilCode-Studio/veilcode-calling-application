import "@/components/landing/landing.css";
import { SiteHeader } from "@/components/landing/site-header";
import { Hero } from "@/components/landing/hero";
import { TrustStrip } from "@/components/landing/trust-strip";
import { WorkflowTabs } from "@/components/landing/workflow-tabs";
import { FeatureSection } from "@/components/landing/feature-section";
import { StepsSection } from "@/components/landing/steps-section";
import { PricingSection } from "@/components/landing/pricing-section";
import { PrivacySection } from "@/components/landing/privacy-section";
import { FaqSection } from "@/components/landing/faq-section";
import { CtaSection } from "@/components/landing/cta-section";
import { StickyCta } from "@/components/landing/sticky-cta";
import { SiteFooter } from "@/components/landing/site-footer";

export default function HomePage() {
  return (
    <div className="lp">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <SiteHeader />
      <main id="main-content">
        <Hero />
        <TrustStrip />
        <WorkflowTabs />
        <FeatureSection />
        <StepsSection />
        <PricingSection />
        <PrivacySection />
        <FaqSection />
        <CtaSection />
      </main>
      <SiteFooter />
      <StickyCta />
    </div>
  );
}
