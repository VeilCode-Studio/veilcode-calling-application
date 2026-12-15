import "./auth.css";
import Link from "next/link";
import { ArrowLeft, BarChart3, CalendarClock, Check, FileAudio, Gift, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/landing/brand-mark";

interface AuthShellProps { mode: "sign-in" | "sign-up"; children: React.ReactNode }

const copy = {
  "sign-up": {
    kicker: "Free trial for every new account",
    title: <>Start calling in <em>minutes.</em></>,
    lead: "Create your workspace, verify the number you already own and place your first call with trial credit. No card needed.",
    points: [["Verify your email and number", Check], ["Hear the quote before every call", Check], ["Keep notes, outcomes and follow-ups", Check]],
  },
  "sign-in": {
    kicker: "Secure workspace access",
    title: <>Welcome <em>back.</em></>,
    lead: "Pick up where your last call left off. Your callbacks, history and dashboard are waiting.",
    points: [["Callbacks due today", CalendarClock], ["Reviews and recordings", FileAudio], ["Your outreach dashboard", BarChart3]],
  },
} as const;

export function AuthShell({ mode, children }: AuthShellProps) {
  const content = copy[mode];
  return (
    <main className="au">
      <section className="au-panel" aria-label="About VeilCall">
        <div className="au-aurora" aria-hidden="true"><i /><i /><i /></div>
        <div className="au-panel-inner">
          <BrandMark />
          <div className="au-panel-body">
            <span className="au-kicker">{mode === "sign-up" ? <Gift size={14} /> : <ShieldCheck size={14} />} {content.kicker}</span>
            <h1>{content.title}</h1>
            <p>{content.lead}</p>
            <ul className="au-points">
              {content.points.map(([text, Icon]) => <li key={text}><span><Icon size={15} /></span>{text}</li>)}
            </ul>
            {mode === "sign-up" && (
              <div className="au-trial" aria-label="Free trial details">
                <strong>$1</strong>
                <div><b>Free trial credit</b><small>7 days · outbound UK and Australia · never converts automatically</small></div>
              </div>
            )}
          </div>
          <p className="au-note"><ShieldCheck size={16} /> Only approved operators may place calls.</p>
        </div>
      </section>
      <section className="au-form" aria-label="Account access">
        <Link href="/" className="au-back"><ArrowLeft size={16} /> Back to the site</Link>
        <div className="au-form-card">{children}</div>
      </section>
    </main>
  );
}
