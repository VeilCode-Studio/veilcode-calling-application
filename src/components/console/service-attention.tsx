'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {Activity,AlertTriangle,CheckCircle2,Clock3,ExternalLink,RefreshCw,Save,ShieldCheck} from 'lucide-react';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Accordion,AccordionItem,AccordionTrigger,AccordionContent} from '@/components/ui/accordion';
import {Checkbox} from '@/components/ui/checkbox';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Skeleton} from '@/components/ui/skeleton';
import type {ServiceHealthReport} from '@/lib/service-health-types';

const dueDate=(value:string)=>new Date(`${value}T12:00:00Z`).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});

export function ServiceAttention({compact=false}:{compact?:boolean}){
  const [showAll,setShowAll]=useState(false);
  const [data,setData]=useState<ServiceHealthReport|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [emailEnabled,setEmailEnabled]=useState(false),[threshold,setThreshold]=useState('5'),[dirty,setDirty]=useState(false);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch('/api/admin/service-health',{cache:'no-store',signal}),value=await response.json();
    if(!response.ok)throw new Error(value.error||'Service checks could not be loaded.');
    if(!signal?.aborted){setData(value);setError('');}
    return value as ServiceHealthReport;
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    async function initialize(){try{const value=await load(controller.signal);if(!controller.signal.aborted){setEmailEnabled(value.preference.emailEnabled);setThreshold(String(value.preference.thresholdCents/100));}}catch(issue){if(!controller.signal.aborted)setError(issue instanceof Error?issue.message:'Service checks could not be loaded.');}}
    void initialize();const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load(controller.signal).catch(()=>{if(!controller.signal.aborted)setError('Automatic service checks could not refresh. Use Refresh service checks to retry.');});},300000);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[load]);
  async function refreshChecks(){setError('');setBusy(true);try{const value=await load();if(!dirty){setEmailEnabled(value.preference.emailEnabled);setThreshold(String(value.preference.thresholdCents/100));}}catch(issue){setError(issue instanceof Error?issue.message:'Service checks could not be loaded.');}finally{setBusy(false);}}
  const attention=data?.checks.filter(check=>check.status!=='ok')??[],warnings=attention.filter(check=>check.status==='warning');
  const SummaryIcon=error?AlertTriangle:!data?RefreshCw:warnings.length?AlertTriangle:attention.length?Clock3:CheckCircle2;
  return <Card className={`service-attention${compact?' service-attention-compact':''}`}><CardHeader><div className="service-attention-heading"><div className="flex items-center gap-3"><Activity className="text-emerald-700" aria-hidden="true"/><CardTitle role="heading" aria-level={2}>Service checks</CardTitle><Badge variant="owner"><ShieldCheck aria-hidden="true"/>Owner only</Badge></div><Badge variant={error?'destructive':!data?'info':warnings.length?'warning':attention.length?'pending':'success'}><SummaryIcon aria-hidden="true"/>{error?'Checks unavailable':!data?'Checking services':warnings.length?`${warnings.length} need attention`:attention.length?'Checks pending':'All clear'}</Badge>{compact&&<Button variant="ghost" size="icon-sm" aria-label="Refresh service checks" title={data?`Checked ${new Date(data.checkedAt).toLocaleString()}`:'Refresh service checks'} disabled={busy} onClick={()=>void refreshChecks()}><RefreshCw size={14}/></Button>}</div></CardHeader><CardContent className="space-y-4">
    {!data&&!error&&<div role="status" aria-label="Loading service checks"><Skeleton className="h-4 w-64 max-w-full"/><Skeleton className="mt-3 h-4 w-40"/></div>}
    {error&&<p className="review-message" role="alert">{error}</p>}
    {data&&<><div className="service-check-list">{(compact?(showAll?data.checks:[...attention,...data.checks.filter(check=>check.status==='ok')].slice(0,3)):attention.length?attention:[{key:'healthy',title:'Calling services look healthy',detail:'Balance, scheduled jobs, audio cleanup and payment confirmations have no tracked issues.',status:'ok' as const,href:'/console/costs'}]).map(check=><div key={check.key} className="service-check-item" data-status={check.status}>{check.status==='ok'?<CheckCircle2 size={19} aria-hidden="true"/>:check.status==='unknown'?<Clock3 size={19} aria-hidden="true"/>:<AlertTriangle size={19} aria-hidden="true"/>}<div><strong>{check.title}</strong><p>{check.detail}</p>{check.due&&check.status!=='ok'&&<p className="service-check-due"><Clock3 size={13} aria-hidden="true"/>{check.status==='warning'?'Overdue since':'Due'} {dueDate(check.due)}</p>}<Button asChild variant="info-soft" size="sm" className="service-check-action"><Link href={check.href} {...(check.href.startsWith('https:')?{target:'_blank',rel:'noopener noreferrer'}:{})}>Review details<ExternalLink size={12} aria-hidden="true"/></Link></Button></div><Badge variant={check.status==='warning'?'warning':check.status==='ok'?'success':'pending'}>{check.status==='ok'?<CheckCircle2 aria-hidden="true"/>:check.status==='unknown'?<Clock3 aria-hidden="true"/>:<AlertTriangle aria-hidden="true"/>}{check.status==='ok'?(check.due?'Done':'Healthy'):check.due?(check.status==='warning'?'Overdue':'To do'):check.status==='unknown'?'Awaiting check':'Needs attention'}</Badge></div>)}</div>
      {compact&&data.checks.length>3&&<Button variant="link" size="sm" onClick={()=>setShowAll(value=>!value)}>{showAll?'Show summary':`View all ${data.checks.length} checks`}</Button>}
      <Accordion type="single" collapsible><AccordionItem value="preferences"><AccordionTrigger>Service alert preferences</AccordionTrigger><AccordionContent><div className="service-alert-settings">
        <div className="flex items-start gap-3"><Checkbox id="service-alert-email" checked={emailEnabled} disabled={busy||(!data.emailConfigured&&!emailEnabled)} onCheckedChange={value=>{setEmailEnabled(value===true);setDirty(true);setMessage('');}}/><div><Label htmlFor="service-alert-email">Email me when service needs attention</Label><p className="mt-2 text-sm text-muted-foreground">{data.recipient?`Alerts go to your verified primary email: ${data.recipient}.`:'Verify your primary account email before enabling alerts.'} Alerts contain service status, not call recordings or contact lists.</p></div></div>
        {!data.emailConfigured&&<p className="text-sm text-muted-foreground">Email alerts are available only in production with email delivery configured.</p>}
        <div><Label htmlFor="service-balance-threshold">Alert at or below this Twilio balance (USD)</Label><Input id="service-balance-threshold" type="number" inputMode="decimal" min="1" max="1000" step="0.01" value={threshold} disabled={busy} onChange={event=>{setThreshold(event.target.value);setDirty(true);setMessage('');}}/><p className="mt-2 text-sm text-muted-foreground">This is a notification threshold. Existing paid-call credit limits still apply; provider charges do not stop at this balance.</p></div>
        {data.deliveryStatus==='failed'&&<p role="alert" className="review-message">The last service email could not be confirmed. Check your primary email and delivery configuration, then retry alert delivery below. The next scheduled check will process it.</p>}
        <Button variant="info" disabled={busy||(!dirty&&!(data.deliveryStatus==='failed'&&emailEnabled))} onClick={async()=>{const amount=Number(threshold),thresholdCents=Math.round(amount*100);if(!threshold.trim()||!Number.isFinite(amount)||!/^\d+(\.\d{1,2})?$/.test(threshold)||thresholdCents<100||thresholdCents>100000){setError('Choose a USD threshold from $1 to $1,000, with at most two decimal places.');return;}setBusy(true);setError('');setMessage('');try{const response=await fetch('/api/admin/service-health',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({emailEnabled,thresholdCents})});const value=await response.json();if(!response.ok)throw new Error(value.error||'Preferences could not be saved.');setData(value);setDirty(false);setMessage(data.deliveryStatus==='failed'&&!dirty?'Alert delivery queued for the next scheduled check.':'Service alert preferences saved.');}catch(issue){setError(issue instanceof Error?issue.message:'Preferences could not be saved.');}finally{setBusy(false);}}}><Save size={15} aria-hidden="true"/>{busy?'Saving...':data.deliveryStatus==='failed'&&!dirty&&emailEnabled?'Retry alert delivery':'Save alert preferences'}</Button>
        {message&&<p role="status" className="text-sm text-emerald-700">{message}</p>}
      </div></AccordionContent></AccordionItem></Accordion>
      {!compact&&<p className="text-xs text-muted-foreground">Checked {new Date(data.checkedAt).toLocaleString()}. Scheduled checks run about every five minutes and may be delayed.</p>}</>}
    {!compact&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>void refreshChecks()}><RefreshCw size={15} aria-hidden="true"/>Refresh service checks</Button>}
  </CardContent></Card>;
}
