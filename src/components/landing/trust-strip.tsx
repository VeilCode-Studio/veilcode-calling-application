const stack = ["Twilio Programmable Voice", "Clerk authentication", "Stripe payments", "Resend email", "PostgreSQL", "Next.js"];

export function TrustStrip() {
  return (
    <section className="lp-trust" aria-label="Built on trusted infrastructure">
      <p>Built on infrastructure teams already trust</p>
      <div className="lp-marquee">
        <div className="lp-marquee-track">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1}>{stack.map((name) => <li key={name}><i />{name}</li>)}</ul>
          ))}
        </div>
      </div>
    </section>
  );
}
