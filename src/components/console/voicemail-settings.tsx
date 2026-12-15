'use client';
import {useCallback,useEffect,useState} from 'react';
import {Voicemail,RefreshCw,Save} from 'lucide-react';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import Link from 'next/link';
import {Switch} from '@/components/ui/switch';
import {InfoHint} from './info-hint';
import {Label} from '@/components/ui/label';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
interface Preference {available:boolean;enabled:boolean;retentionDays:number;maxSeconds:number}
export function VoicemailSettings(){
  const [preference,setPreference]=useState<Preference|null>(null),[enabled,setEnabled]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch('/api/voice/inbound/preferences',{cache:'no-store',signal});
    if(response.status===401||response.status===403)return;
    const data=await response.json();if(!response.ok)throw new Error(data.error||'Voicemail settings could not be loaded.');
    if(!signal?.aborted){setPreference(data);setEnabled(data.enabled);setError('');}
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    async function initialize(){try{await load(controller.signal);}catch(issue){if(!controller.signal.aborted)setError(issue instanceof Error?issue.message:'Voicemail settings could not be loaded.');}}
    void initialize();return()=>controller.abort();
  },[load]);
  if(!error&&(!preference||(!preference.available&&!preference.enabled)))return null;
  return <Card className="voicemail-settings"><CardHeader><div className="flex items-center gap-3"><Voicemail className="text-blue-600" aria-hidden="true"/><CardTitle role="heading" aria-level={2}>When you miss a call</CardTitle></div></CardHeader><CardContent className="space-y-5">
    {error&&<div role="alert" className="review-message">{error}<Button variant="outline" size="sm" disabled={busy} onClick={()=>{setBusy(true);void load().catch(issue=>setError(issue.message)).finally(()=>setBusy(false));}}><RefreshCw size={15} aria-hidden="true"/>Retry</Button></div>}
    {preference&&<><Badge variant="outline" className="border-blue-100 bg-blue-50 text-blue-700">Optional voicemail · Provider charges apply</Badge><div className="voicemail-toggle"><Switch id="voicemail-enabled" checked={enabled} disabled={busy||(!preference.available&&!enabled)} onCheckedChange={value=>{setEnabled(value);setMessage('');}}/><div className="space-y-2"><Label htmlFor="voicemail-enabled">Offer voicemail after an unanswered call</Label><InfoHint label="How voicemail works">Unanswered callers must press 1 to consent before recording starts. Messages are limited to {preference.maxSeconds} seconds and expire after {preference.retentionDays} days.</InfoHint></div></div>
      <div className="rounded-xl border bg-muted/30 p-4 text-sm leading-relaxed"><strong>Your messages stay in Call history</strong><div className="account-help-row"><Button asChild variant="link"><Link href="/console/history">Open Call history</Link></Button><InfoHint label="Message privacy">Listen privately, download or delete a message, then return the call or schedule a follow-up. Conversation recording requires its separate consent confirmation.</InfoHint></div></div>
      {!preference.available&&<p className="text-sm text-muted-foreground">Voicemail cannot record while incoming calling or recording is unavailable. You can still turn this preference off.</p>}
      <Button className="account-primary" disabled={busy||enabled===preference.enabled} onClick={async()=>{setBusy(true);setError('');setMessage('');try{const response=await fetch('/api/voice/inbound/preferences',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Voicemail settings could not be saved.');setPreference(data);setEnabled(data.enabled);setMessage(data.enabled?'Voicemail is enabled for unanswered incoming calls.':'Voicemail is off. Existing messages remain available until their expiry.');}catch(issue){setError(issue instanceof Error?issue.message:'Voicemail settings could not be saved.');}finally{setBusy(false);}}}><Save size={16} aria-hidden="true"/>{busy?'Saving...':'Save voicemail preference'}</Button>
      {message&&<p role="status" className="text-sm text-emerald-700">{message}</p>}</>}
  </CardContent></Card>;
}
