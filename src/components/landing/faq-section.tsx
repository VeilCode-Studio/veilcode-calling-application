import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const faqs = [
  { q: "Do I need to buy a new phone number?", a: "No. You can verify a number you already own and use it as your caller ID. If you would rather have a dedicated number, you can request one and it is arranged for you when available." },
  { q: "Which countries can I call?", a: "The dialer supports the United States, Canada, the United Kingdom and Australia. Which routes you can use depends on your number and what has been enabled for your account." },
  { q: "How much does it cost?", a: "Calling uses prepaid credit. Before every call the dialer shows the rate and the maximum charge, so you decide with the price in front of you. Plan and credit details are in Billing once your workspace is approved." },
  { q: "Are my calls recorded?", a: "Only if recording is switched on for your account, and callers are told. Recordings are private to your workspace, kept for 30 days, and you can play, download or delete them." },
  { q: "Who can see my workspace?", a: "Only you and the people you have been approved with. Contacts, notes, follow-ups and recordings are private to your own workspace." },
  { q: "Can I receive calls as well?", a: "Yes, on numbers that have been approved for incoming routing. Unanswered calls can go to an optional voicemail that asks the caller for consent before recording." },
];

export function FaqSection() {
  return (
    <section id="faq" className="lp-section lp-tint lp-reveal" aria-labelledby="faq-title">
      <div className="lp-shell lp-faq">
        <div className="lp-section-head lp-left">
          <span className="lp-kicker">Questions</span>
          <h2 id="faq-title">Before you sign up.</h2>
          <p>Short answers to what people ask first. Anything else, write to <a href="mailto:support@veilcode.studio">support@veilcode.studio</a>.</p>
        </div>
        <Accordion type="single" collapsible className="lp-accordion">
          {faqs.map((faq, index) => (
            <AccordionItem value={`faq-${index}`} key={faq.q}>
              <AccordionTrigger>{faq.q}</AccordionTrigger>
              <AccordionContent>{faq.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
