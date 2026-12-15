import { Headset, LockKeyhole, Shield, Zap } from "lucide-react";
import {Card} from '@/components/ui/card';
import {DialerActivity} from '@/components/console/dialer-activity';
import './dialer-workspace.css';
import { Dialer } from "@/components/console/dialer";
import type { CallerIdOption } from "@/lib/caller-id-types";
import type { Contact } from "@/lib/contact-types";

export function CallWorkspace({ configured, setupIssues, callerIds, recordingEnabled = false, reviewEnabled = false, initialContact, contactError,paid=false }: {
  configured: boolean; setupIssues: string[]; callerIds: CallerIdOption[]; recordingEnabled?:boolean; reviewEnabled?:boolean;
  initialContact?:Pick<Contact,"id"|"name"|"phone"|"country">; contactError?:string;paid?:boolean;
}) {
  return <div className="dialer-page dialer-redesign">
    <div className="shell dialer-title-row">
      <div><p className="dialer-eyebrow"><span className="dialer-blink" /> WORKSPACE / OUTBOUND CALLING</p>
      <h1>Dialer</h1>
      <p>{paid?'Call approved UK and Australia routes with a price quote before each call.':'Call contacts using one of your approved calling numbers. UK and Australia calling has been verified; other routes depend on account permissions.'}</p></div>

    </div>
    {contactError && <p className="shell review-message" role="alert">{contactError}</p>}
    <div className="shell dialer-grid">
      <Card className="dialer-aside" role="complementary" aria-label="Calling workspace">
        <div className="dialer-aside-top"><span className="dialer-panel-number">CALLING WORKSPACE</span><Headset size={24}/></div>
        <h2><span>Your voice.</span> <span>Your number.</span></h2>
        <p>Audio travels over your internet connection. Twilio completes the telephone call.</p>
        <div className="dialer-aside-line" />
        <div className="dialer-aside-fact"><LockKeyhole size={18}/><span><strong>Restricted access</strong><small>Authorized operators only</small></span></div>
        <div className="dialer-aside-fact"><Shield size={18}/><span><strong>Controlled caller ID</strong><small>Configured on the server</small></span></div>
        <div className="dialer-aside-fact"><Zap size={18}/><span><strong>{paid?'UK & Australia':'US, Canada, UK & Australia'}</strong><small>Account permissions apply</small></span></div>
      </Card>
      <Dialer key={initialContact?.id ?? "manual"} paid={paid} configured={configured} setupIssues={setupIssues} callerIds={callerIds} recordingEnabled={recordingEnabled} reviewEnabled={reviewEnabled} initialContact={initialContact}/>
      <DialerActivity enabled={reviewEnabled} paid={paid} recordingEnabled={recordingEnabled}/>
    </div>
    <div className="shell dialer-footnote">Use the service only for lawful outreach. Recipient consent, telemarketing rules, and Twilio charges remain your responsibility.</div>
  </div>;
}
