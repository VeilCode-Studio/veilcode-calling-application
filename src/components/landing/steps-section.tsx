import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const steps = [
  { title: "Create your account", copy: "Sign up, verify your email and tell us your name and country." },
  { title: "Verify your number", copy: "Prove you own the number you want to call from with a short verification call." },
  { title: "Get approved", copy: "Each workspace is reviewed before calling opens, so only approved operators can dial." },
  { title: "Start calling", copy: "Pick a destination, check the quoted rate and press call. Everything is saved for review." },
];

export function StepsSection() {
  return (
    <section id="how-it-works" className="lp-section lp-dark lp-reveal" aria-labelledby="steps-title">
      <div className="lp-shell">
        <div className="lp-section-head">
          <span className="lp-kicker">How it works</span>
          <h2 id="steps-title">Live in four <em>simple steps.</em></h2>
          <p>A short, guided setup. You can finish most of it in a single sitting.</p>
        </div>
        <ol className="lp-steps">
          {steps.map((step, index) => (
            <li className="lp-step" key={step.title}>
              <span className="lp-step-number">{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.copy}</p>
            </li>
          ))}
        </ol>
        <div className="lp-steps-cta">
          <Button asChild size="lg" className="lp-btn lp-btn-light lp-btn-lg"><Link href="/sign-up">Start setup <ArrowRight size={18} /></Link></Button>
          <span>Calling routes are enabled per account once your number and workspace are approved.</span>
        </div>
      </div>
    </section>
  );
}
