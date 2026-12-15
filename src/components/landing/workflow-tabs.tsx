"use client";
import { CalendarClock, Check, CreditCard, FileAudio, PhoneCall, Play, Star } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const tabs = [
  { value: "call", label: "Call", icon: PhoneCall, title: "Dial from the browser, with the price up front.", copy: "No handset, no SIM, no surprises. Pick a destination, check the quote and press call.", points: ["Calls from a number you verified", "Rate and maximum charge shown first", "Choose microphone and speaker", "Live call quality while you talk"] },
  { value: "review", label: "Review", icon: FileAudio, title: "Every conversation stays reviewable.", copy: "Notes, outcome and quality rating are saved with the call, with a private recording when it is on.", points: ["Outcome and notes per call", "Quality ratings you can trend", "Private recordings, kept 30 days", "Play, download or delete any time"] },
  { value: "follow", label: "Follow up", icon: CalendarClock, title: "The callback happens, because it is on your list.", copy: "Schedule it from the call. Get reminded in the app, and by email while you are away.", points: ["Callbacks with date and time", "Badge and due notices in the console", "Optional email reminders", "Snooze, reschedule or complete"] },
  { value: "pay", label: "Pay", icon: CreditCard, title: "Prepaid credit you can read at a glance.", copy: "Top up, spend and compare what a call cost with what you were quoted. Nothing hidden.", points: ["Prepaid credit, no auto top-up", "Per-call quote and final charge", "Cost view by route and month", "Hosted, secure checkout"] },
];

function Mock({ kind }: { kind: string }) {
  if (kind === "call") return (
    <div className="lp-mock-stack">
      <div className="lp-mock-field"><small>Calling from</small><strong>+44 20 •••• 0123 <span className="lp-chip">Verified</span></strong></div>
      <div className="lp-mock-field"><small>Destination</small><strong>Australia · +61 2 5550 0123</strong></div>
      <div className="lp-mock-quote"><div><small>Quote</small><strong>Rate and max charge</strong></div><span className="lp-chip lp-chip-amber">Review</span></div>
      <div className="lp-mock-call"><PhoneCall size={18} /> Accept quote and call</div>
    </div>
  );
  if (kind === "review") return (
    <div className="lp-mock-stack">
      <div className="lp-mock-row"><span className="lp-avatar">AH</span><div><strong>Amelia Hart</strong><small>Today · 6 min</small></div><span className="lp-pill" data-tone="green">Interested</span></div>
      <div className="lp-mock-note">“Wants pricing for three seats. Send the summary by Friday.”</div>
      <div className="lp-mock-player"><span><Play size={14} fill="currentColor" /></span><div className="lp-wave">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ "--w": `${28 + ((i * 37) % 62)}%` } as React.CSSProperties} />)}</div><small>2:41</small></div>
      <div className="lp-stars" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Star key={i} size={17} fill={i < 4 ? "currentColor" : "none"} />)}<small>Call quality</small></div>
    </div>
  );
  if (kind === "follow") return (
    <div className="lp-mock-stack">
      {[["Northside Dental", "Today, 15:30", "Due soon", "amber"], ["Amelia Hart", "Tomorrow, 10:00", "Scheduled", "green"], ["Marcus Bell", "Fri, 09:15", "Scheduled", "green"]].map(([name, when, tag, tone]) => (
        <div className="lp-mock-row" key={name}><span className="lp-tile" data-tone={tone === "amber" ? "amber" : "green"}><CalendarClock size={18} /></span><div><strong>{name}</strong><small>{when}</small></div><span className="lp-pill" data-tone={tone}>{tag}</span></div>
      ))}
      <div className="lp-mock-note"><Check size={15} /> Email reminder on · sent 15 minutes before</div>
    </div>
  );
  return (
    <div className="lp-mock-stack">
      <div className="lp-mock-balance"><small>Calling credit</small><strong>Prepaid</strong><div className="lp-progress"><i /></div><small>Top up any time. Nothing renews automatically.</small></div>
      <div className="lp-mock-row"><span className="lp-tile"><PhoneCall size={18} /></span><div><strong>UK mobile · 3 min</strong><small>Quoted and charged match</small></div><span className="lp-pill" data-tone="green">Settled</span></div>
      <div className="lp-mock-row"><span className="lp-tile" data-tone="amber"><PhoneCall size={18} /></span><div><strong>AU mobile · no answer</strong><small>Attempt fee only</small></div><span className="lp-pill">Settled</span></div>
    </div>
  );
}

export function WorkflowTabs() {
  return (
    <section id="features" className="lp-section lp-reveal" aria-labelledby="workflow-title">
      <div className="lp-shell">
        <div className="lp-section-head">
          <span className="lp-kicker">The platform</span>
          <h2 id="workflow-title">One workspace for <em>the whole conversation.</em></h2>
          <p>Calling is only the first step. VeilCall keeps what happens before and after it in the same place.</p>
        </div>
        <Tabs defaultValue="call" className="lp-tabs">
          <TabsList className="lp-tabs-list" aria-label="Workflow">
            {tabs.map(({ value, label, icon: Icon }) => <TabsTrigger key={value} value={value}><Icon size={16} /> {label}</TabsTrigger>)}
          </TabsList>
          {tabs.map((tab) => (
            <TabsContent key={tab.value} value={tab.value} className="lp-tab-panel">
              <div className="lp-tab-copy">
                <h3>{tab.title}</h3>
                <p>{tab.copy}</p>
                <ul>{tab.points.map((point) => <li key={point}><span><Check size={13} strokeWidth={3} /></span>{point}</li>)}</ul>
              </div>
              <div className="lp-mock"><span className="lp-sample">Sample data</span><Mock kind={tab.value} /></div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}
