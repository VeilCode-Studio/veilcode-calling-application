"use client";
import {WorkspaceSkeleton} from '@/components/console/workspace-skeleton';
import {Badge} from '@/components/ui/badge';
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, CheckCircle2, History, ListFilter, Phone, RefreshCw, Settings2 } from "lucide-react";
import {Card,CardContent} from '@/components/ui/card';
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { FollowUpEditor } from "@/components/console/followup-editor";
import type { FollowUpItem, FollowUpPage, FollowUpView } from "@/lib/followup-types";
import { followUpsChanged } from "@/lib/reminder-events";

export function FollowUpsWorkspace({configured}:{configured:boolean}) {
  const [items,setItems]=useState<FollowUpItem[]>([]);
  const [view,setView]=useState<FollowUpView>("open");
  const [cursor,setCursor]=useState<string | null>(null);
  const [loading,setLoading]=useState(configured);
  const [more,setMore]=useState(false);
  const [revision,setRevision]=useState(0);
  const [error,setError]=useState("");
  const [editor,setEditor]=useState<FollowUpItem | null>(null);
  const [dirty,setDirty]=useState(false);
  const [saving,setSaving]=useState(false);
  const [discard,setDiscard]=useState(false);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),60000);return ()=>clearInterval(timer);},[]);
  useEffect(()=>{
    const refresh=()=>setRevision((value)=>value+1);
    const otherTab=(event:StorageEvent)=>{if(event.key===followUpsChanged)refresh();};
    window.addEventListener(followUpsChanged,refresh);window.addEventListener("storage",otherTab);
    return ()=>{window.removeEventListener(followUpsChanged,refresh);window.removeEventListener("storage",otherTab);};
  },[]);
  useEffect(()=>{
    if (!configured) return;
    const controller=new AbortController();
    async function load() {
      try {
        const response=await fetch(`/api/voice/followups?view=${view}`,{cache:"no-store",signal:controller.signal});
        const data=await response.json();if (!response.ok) throw new Error(data.error || "Follow-ups unavailable.");
        if (!controller.signal.aborted) {setItems(data.items);setCursor(data.nextCursor);setNow(Date.now());}
      } catch(issue) {if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : "Follow-ups unavailable.");}
      finally {if (!controller.signal.aborted) setLoading(false);}
    }
    void load();return ()=>controller.abort();
  },[configured,view,revision]);
  function reload(){setLoading(true);setError("");setItems([]);setRevision((value)=>value+1);}
  function close(){if (saving) return;if (dirty) setDiscard(true);else setEditor(null);}
  return <div className="contacts-page followups-page shell">
    <div className="history-title"><div><p className="dialer-eyebrow"><span className="dialer-blink"/> VEILCALL / NEXT CONVERSATIONS</p><h1>Follow-ups</h1><p>Your callbacks, in order. Make room for the people who asked to hear from you.</p></div><Button asChild variant="info-soft"><Link href="/console/history"><History aria-hidden="true"/>Open call history<ArrowUpRight aria-hidden="true"/></Link></Button></div>
    <div className="followups-toolbar"><div className="followups-filter"><span className="followups-filter-icon"><ListFilter size={19} aria-hidden="true"/></span><div><Label htmlFor="followup-view">Show follow-ups</Label><Select disabled={!configured || loading || more} value={view} onValueChange={value=>{setView(value as FollowUpView);setLoading(true);setItems([]);setError("");}}>
      <SelectTrigger id="followup-view"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="open">All open callbacks</SelectItem><SelectItem value="overdue">Overdue</SelectItem><SelectItem value="upcoming">Upcoming</SelectItem><SelectItem value="completed">Completed</SelectItem></SelectContent>
    </Select></div></div><Button variant="info-soft" disabled={!configured || loading || more} onClick={reload}><RefreshCw aria-hidden="true" className={loading?'animate-spin motion-reduce:animate-none':''}/>{loading?'Refreshing…':'Refresh'}</Button></div>
    {loading && <WorkspaceSkeleton label="Loading follow-ups"/>}
    {error && <div className="review-message" role="alert">{error}<Button variant="outline" size="sm" disabled={loading || more} onClick={reload}>Retry</Button></div>}
    {!configured ? <div className="history-empty"><h2>Follow-up storage is not connected yet.</h2><p>You can continue calling from the dialer.</p></div>
      : !loading && !error && items.length===0 ? <Card className="followups-empty"><CardContent><span className="followups-empty-symbol">{view==='completed'?<CheckCircle2 size={30} aria-hidden="true"/>:<CalendarClock size={30} aria-hidden="true"/>}</span><Badge variant={view==='overdue'?'success':'info'}>{view==='overdue'?'All caught up':view==='completed'?'Completed callbacks':'Your next conversations'}</Badge><h2>{view==='completed'?'No completed callbacks yet.':view==='overdue'?'No overdue callbacks.':view==='upcoming'?'Nothing scheduled ahead.':'Make time for your next conversation.'}</h2><p>{view==='overdue'?'You have no overdue callbacks. Review your call history to plan the next follow-up.':'Choose a conversation from call history, select Callback needed, and set a date and time.'}</p><Button asChild variant="info"><Link href="/console/history"><History aria-hidden="true"/>Choose a call<ArrowUpRight aria-hidden="true"/></Link></Button><span className="followups-empty-note">Your saved callbacks will appear here.</span></CardContent></Card>
      : items.length>0 ? <div className="contacts-directory"><Table><TableHeader><TableRow><TableHead>Contact</TableHead><TableHead>Callback</TableHead><TableHead>Note</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
        <TableBody>{items.map((item)=><TableRow key={item.callSid}><TableCell><div className="contact-person"><strong>{item.name || item.phone}</strong><span>{item.name ? item.phone : item.country}{item.company ? ` · ${item.company}` : ""}</span></div></TableCell>
          <TableCell><div className="contact-number"><time dateTime={item.callbackAt!}>{new Date(item.callbackAt!).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</time><Badge variant={item.completed?'success':Date.parse(item.callbackAt!)<now?'warning':'info'}>{item.completed ? "Completed" : Date.parse(item.callbackAt!)<now ? "Overdue" : "Upcoming"}</Badge></div></TableCell>
          <TableCell className="contact-notes"><p title={item.note}>{item.note || "—"}</p></TableCell><TableCell><div className="contact-actions"><Button asChild size="sm"><Link href={`/console?callback=${item.callSid}`} aria-label={`Open callback to ${item.name || item.phone} in dialer`}><Phone aria-hidden="true"/> Dial</Link></Button>
            <Button variant="info-soft" size="sm" onClick={()=>{setDirty(false);setSaving(false);setEditor(item);}}><Settings2 aria-hidden="true"/>Manage</Button></div></TableCell></TableRow>)}</TableBody></Table>
        {cursor && <div className="contacts-more"><Button variant="outline" disabled={loading || more} onClick={async()=>{
          setMore(true);setError("");
          try {const response=await fetch(`/api/voice/followups?view=${view}&cursor=${encodeURIComponent(cursor)}`,{cache:"no-store"});const data=await response.json() as FollowUpPage & {error?:string};if (!response.ok) throw new Error(data.error || "More follow-ups could not be loaded.");setItems((previous)=>[...previous,...data.items.filter((item)=>!previous.some((old)=>old.callSid===item.callSid))]);setCursor(data.nextCursor);}
          catch(issue){setError(issue instanceof Error ? issue.message : "More follow-ups could not be loaded.");}finally{setMore(false);}
        }}>{more ? "Loading…" : "Load more callbacks"}</Button></div>}
      </div> : null}
    <p className="history-footnote">Times use your browser’s timezone. Callbacks are reminders inside VeilCall; opening the dialer never starts a call or completes a follow-up.</p>
    <Dialog open={!!editor} onOpenChange={(open)=>{if (!open) close();}}><DialogContent className="followup-dialog" onInteractOutside={(event)=>event.preventDefault()}><DialogHeader><DialogTitle>Manage callback</DialogTitle><DialogDescription>{editor?.name || editor?.phone} · Reschedule, update the note, or mark it completed.</DialogDescription></DialogHeader>
      {editor && <FollowUpEditor key={editor.callSid} callSid={editor.callSid} initial={editor} onDirtyChange={setDirty} onBusyChange={setSaving} onSaved={()=>{setEditor(null);reload();}}/>}
      <Button variant="outline" disabled={saving} onClick={close}>Close</Button>
    </DialogContent></Dialog>
    <AlertDialog open={discard} onOpenChange={setDiscard}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Discard follow-up changes?</AlertDialogTitle><AlertDialogDescription>Your changes have not been saved.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={()=>{setEditor(null);setDiscard(false);setDirty(false);}}>Discard changes</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
