"use client";
import { useEffect, useId, useState } from "react";
import { Clock, Mail, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {Badge} from '@/components/ui/badge';
import {Skeleton} from '@/components/ui/skeleton';
import {Accordion,AccordionItem,AccordionTrigger,AccordionContent} from '@/components/ui/accordion';
import type { EmailSettings } from "@/lib/email-reminder-types";

export function EmailReminderSettings() {
  const id=useId();
  const [data,setData]=useState<EmailSettings | null>(null);
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void(async()=>{
      try{const response=await fetch("/api/voice/reminders/email/preferences",{cache:"no-store",signal:controller.signal});const value=await response.json();if(!response.ok)throw new Error(value.error || "Email settings unavailable.");if(!controller.signal.aborted){setData(value);setEnabled(value.enabled);setError("");}}
      catch(issue){if(!controller.signal.aborted)setError(issue instanceof Error ? issue.message : "Email settings unavailable.");}
    })();return ()=>controller.abort();
  },[revision]);
  return <section className="email-reminder-settings" aria-labelledby={`${id}-title`}>
    <div className="email-settings-heading"><span className="email-settings-icon"><Mail size={20} aria-hidden="true"/></span><div><h3 id={`${id}-title`}>Email reminders</h3><p>Stay informed when VeilCall is closed.</p></div>{data&&<Badge variant={data.enabled?'secondary':'outline'}>{data.enabled?'On':'Off'}</Badge>}</div>
    {data ? <form onSubmit={async(event)=>{
      event.preventDefault();if(busy)return;setBusy(true);setError("");setMessage("");
      try {
        const response=await fetch("/api/voice/reminders/email/preferences",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone})});
        const value=await response.json();if(!response.ok)throw new Error(value.error || "Email settings could not be saved.");setData(value);setEnabled(value.enabled);setMessage(value.enabled ? "Email reminders enabled for future callbacks." : "Email reminders disabled.");
      } catch(issue){setData(null);setError(issue instanceof Error ? issue.message : "Email settings could not be confirmed. Reload before retrying.");}
      finally{setBusy(false);}
    }}>
      <div className="email-reminder-choice"><Checkbox id={`${id}-enabled`} checked={enabled} disabled={busy||(!data.configured&&!data.enabled)||(!data.recipient&&!data.enabled)} onCheckedChange={value=>{setEnabled(value===true);setMessage('');}}/><Label htmlFor={`${id}-enabled`}><strong>Email me when a callback becomes due</strong><span>Opt in to reminders for future callbacks.</span></Label></div>
      <div className="email-recipient"><span>DELIVER TO</span><strong>{data.recipient||'No verified email address'}</strong>{!data.recipient&&<p>Verify your primary account email to enable delivery.</p>}</div>
      <Accordion type="single" collapsible className="email-delivery-details"><AccordionItem value="delivery"><AccordionTrigger><span><Clock size={14} aria-hidden="true"/>Delivery timing &amp; details</span></AccordionTrigger><AccordionContent><ul><li>New callbacks are checked about every five minutes, even when the app is closed.</li><li>Scheduled checks may be delayed.</li><li>Enabling email reminders does not send earlier overdue callbacks.</li></ul></AccordionContent></AccordionItem></Accordion>
      {!data.configured && <p className="reminder-hint">Email delivery is not configured yet. You can still use in-app reminders.</p>}
      {data.lastSentAt && <p className="reminder-hint email-last-sent"><CheckCircle2 size={13} aria-hidden="true"/>Last email accepted for delivery: {new Date(data.lastSentAt).toLocaleString()}.</p>}
      {data.lastStatus==="failed" && <p className="reminder-hint text-destructive">The latest email could not be confirmed. Your callback is still available in VeilCall.</p>}
      <div className="email-settings-save">{enabled!==data.enabled&&<Badge variant="warning">Unsaved change</Badge>}<Button size="sm" variant="info" disabled={busy || enabled===data.enabled}>{busy ? "Saving…" : "Save email preference"}</Button></div>
    </form> : !error && <div role="status" aria-label="Loading email settings"><Skeleton className="h-16 w-full rounded-lg"/><Skeleton className="mt-3 h-8 w-36"/><span className="sr-only">Loading email settings</span></div>}
    {error && <div><p className="reminder-hint text-destructive" role="alert">{error}</p><Button size="sm" variant="outline" disabled={busy} onClick={()=>{setError("");setRevision(value=>value+1);}}>Reload email settings</Button></div>}
    <p className="reminder-feedback" role="status">{message}</p>
  </section>;
}
