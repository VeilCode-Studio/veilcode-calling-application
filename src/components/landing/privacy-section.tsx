import { FileLock2, Mic, ShieldAlert, UserRoundCheck } from "lucide-react";

const items = [
  { tone: "green", icon: Mic, title: "Recording needs consent", copy: "Voicemail callers must press a key after hearing why the message is recorded. Recordings are kept for 30 days." },
  { tone: "blue", icon: UserRoundCheck, title: "Approved operators only", copy: "Workspaces are approved by the owner. A suspended account is locked out of the console straight away." },
  { tone: "amber", icon: ShieldAlert, title: "Do-not-call respected", copy: "Numbers on your do-not-call list are blocked at the dialer, not just flagged." },
  { tone: "rose", icon: FileLock2, title: "Your data, on request", copy: "Ask for an export or deletion of your account data from inside the app and track the request." },
];

export function PrivacySection() {
  return (
    <section id="privacy" className="lp-section lp-reveal" aria-labelledby="privacy-title">
      <div className="lp-shell lp-privacy">
        <div className="lp-section-head lp-left">
          <span className="lp-kicker">Privacy and control</span>
          <h2 id="privacy-title">Built to be trusted with <em>real conversations.</em></h2>
          <p>Calling is regulated and personal. VeilCall keeps access narrow, recording explicit and your data in your hands.</p>
        </div>
        <div className="lp-privacy-grid">
          {items.map(({ icon: Icon, tone, title, copy }) => (
            <article className="lp-card lp-privacy-item" data-tone={tone} key={title}>
              <span className="lp-tile" data-tone={tone}><Icon size={20} strokeWidth={1.8} /></span>
              <div><h3>{title}</h3><p>{copy}</p></div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
