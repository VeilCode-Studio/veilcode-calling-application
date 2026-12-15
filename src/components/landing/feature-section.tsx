import { BarChart3, BookUser, FileLock2, Voicemail } from "lucide-react";

const features = [
  { icon: BookUser, tone: "green", title: "Contacts and do-not-call", copy: "Import from a spreadsheet, match numbers to your history and block anyone you must not dial." },
  { icon: Voicemail, tone: "blue", title: "Incoming calls and voicemail", copy: "Answer in the browser on approved numbers. Voicemail only records after the caller consents." },
  { icon: BarChart3, tone: "amber", title: "Outreach dashboard", copy: "Calls made, connection rate, interested prospects and callbacks due, for today, 7 or 30 days." },
  { icon: FileLock2, tone: "rose", title: "Your data on request", copy: "Request an export or deletion from inside the app and follow its progress to completion." },
];

export function FeatureSection() {
  return (
    <section className="lp-section lp-tight lp-reveal" aria-labelledby="more-title">
      <div className="lp-shell">
        <h2 id="more-title" className="lp-sr">More in the console</h2>
        <div className="lp-feature-grid">
          {features.map(({ icon: Icon, tone, title, copy }) => (
            <article className="lp-card lp-feature" data-tone={tone} key={title}>
              <span className="lp-tile" data-tone={tone}><Icon size={22} strokeWidth={1.8} /></span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
