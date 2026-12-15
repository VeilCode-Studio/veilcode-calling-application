import { ArrowUpRight, Mic, Phone, Volume2 } from "lucide-react";

const bars = [34, 46, 40, 88, 54, 30, 42];
const days = ["M", "T", "W", "T", "F", "S", "S"];

export function ProductPreview() {
  return (
    <div className="lp-showcase" role="img" aria-label="Example VeilCall widgets: calls per week, the browser dialer and connection rate. The figures are sample data.">
      <article className="lp-widget lp-widget-left" aria-hidden="true">
        <header><div><strong>Calls this week</strong><small>Sample data</small></div><span className="lp-chip">+18%</span></header>
        <div className="lp-bars">
          {bars.map((height, index) => (
            <div key={index} className={index === 3 ? "lp-bar lp-bar-hot" : "lp-bar"} style={{ "--h": `${height}%`, "--d": `${index * 70}ms` } as React.CSSProperties}>
              {index === 3 && <em>18 calls</em>}<i />
              <span>{days[index]}</span>
            </div>
          ))}
        </div>
      </article>

      <article className="lp-widget lp-widget-center" aria-hidden="true">
        <header className="lp-dialer-head">
          <span className="lp-logo-tile">V</span>
          <div><strong>Dialer</strong><small>Ready · browser audio</small></div>
          <span className="lp-live-tag"><i /> Online</span>
        </header>
        <div className="lp-orbit">
          <span className="lp-ring lp-ring-1" /><span className="lp-ring lp-ring-2" /><span className="lp-ring lp-ring-3" />
          <span className="lp-orbit-core"><Phone size={26} /></span>
        </div>
        <p className="lp-dialer-title">Start a conversation.</p>
        <div className="lp-number"><span>+44</span><strong>20 7946 0123</strong></div>
        <div className="lp-controls">
          <span><Mic size={17} /></span>
          <span className="lp-call-btn"><Phone size={17} fill="currentColor" /> Call</span>
          <span><Volume2 size={17} /></span>
        </div>
        <p className="lp-quote">Rate and maximum charge shown before you dial</p>
      </article>

      <article className="lp-widget lp-widget-right" aria-hidden="true">
        <header><div><strong>Connection rate</strong><small>Last 7 days</small></div></header>
        <div className="lp-gauge">
          <svg viewBox="0 0 200 112" fill="none">
            <path d="M20 100A80 80 0 0 1 180 100" pathLength="100" className="lp-gauge-track" />
            <path d="M20 100A80 80 0 0 1 180 100" pathLength="100" className="lp-gauge-fill" />
          </svg>
          <div><strong>68%</strong><small>of calls connected</small></div>
        </div>
        <ul className="lp-legend">
          <li><i data-c="a" /> Connected <b>68%</b></li>
          <li><i data-c="b" /> No answer <b>24%</b></li>
          <li><i data-c="c" /> Busy <b>8%</b></li>
        </ul>
        <span className="lp-widget-btn">View dashboard <ArrowUpRight size={15} /></span>
      </article>
    </div>
  );
}
