"use client";
import Link from "next/link";
import {callbackTarget,callParticipant} from "@/lib/call-participant";
import {missedIncomingCall} from "@/lib/history-view";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark, CalendarDays, CheckCircle2, Clock3, Headphones, PhoneIncoming, PhoneOutgoing, RefreshCw, Save, Star, X } from "lucide-react";
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {statusPillVariant} from '@/lib/status-pill';
import { RecordingPlayer } from "@/components/console/recording-player";
import { FollowUpEditor } from "@/components/console/followup-editor";
import { CallInsights } from "@/components/console/call-insights";
import { CallTexts } from "@/components/console/call-texts";
import type { CallReview, ReviewBookmark } from "@/lib/review-types";

export function CallReviewPanel({ call, onDirtyChange, onUpdated }: {
  call:CallReview; onDirtyChange:(dirty:boolean) => void; onUpdated:(call:CallReview) => void;
}) {
  const target=callbackTarget(call),missed=missedIncomingCall(call);
  const [review,setReview] = useState(call);
  const [detailTab,setDetailTab]=useState('recording');
  const [notes,setNotes] = useState(call.notes);
  const [rating,setRating] = useState<number | null>(call.rating);
  const [bookmarks,setBookmarks] = useState<ReviewBookmark[]>(call.bookmarks);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [followUpDirty,setFollowUpDirty] = useState(false);
  useEffect(()=>{onDirtyChange(dirty || followUpDirty);},[dirty,followUpDirty,onDirtyChange]);
  const [message,setMessage] = useState("");
  const mounted = useRef(true);
  const refresh = useCallback(async (signal?:AbortSignal) => {
    const response = await fetch(`/api/voice/reviews/${call.callSid}`,{cache:"no-store",signal});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "This review could not be refreshed.");
    if (!signal?.aborted && mounted.current) setReview(data);
  },[call.callSid]);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    refresh(controller.signal).catch((issue) => { if (!controller.signal.aborted) setMessage(issue instanceof Error ? issue.message : "Review unavailable."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { mounted.current = false; controller.abort(); };
  },[refresh]);
  function changed() { setDirty(true); setMessage(""); }
  return <section className="review-panel" aria-label="Selected call review">
    <div className="review-panel-heading"><div className="review-identity"><span className="review-identity-icon">{call.direction==='inbound'?<PhoneIncoming size={26}/>:<PhoneOutgoing size={26}/>}</span><div><h2>{call.contactName||callParticipant(call)||'Unknown caller'}</h2><p>{call.direction==='inbound'?'Incoming call':'Outgoing call'}<span aria-hidden="true">{"\u00b7"}</span><Badge variant={missed?'warning':statusPillVariant(call.status)}>{missed?'Missed':call.status.replaceAll('-',' ')}</Badge></p></div></div><Button variant="outline" type="button" size="sm" disabled={loading} aria-label="Refresh recording availability" onClick={()=>{setLoading(true);refresh().catch(issue=>setMessage(issue.message)).finally(()=>{if(mounted.current)setLoading(false);});}}><RefreshCw size={15}/><span>Sync</span></Button></div>
    <dl className="review-call-facts"><div><CalendarDays size={21}/><dt>Date & time</dt><dd>{new Date(call.startedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</dd></div><div><Clock3 size={21}/><dt>Conversation duration</dt><dd>{Math.floor(call.duration/60)}m {call.duration%60}s</dd></div><div><Headphones size={21}/><dt>Recording</dt><dd>{review.recordings.some(row=>!row.deletedAt)?review.recordings.filter(row=>!row.deletedAt).map(row=>row.channels===2?'2 channels':'Mono').join(', '):'No audio'}</dd></div><div><CheckCircle2 size={21}/><dt>Call status</dt><dd><Badge variant={statusPillVariant(call.status)}>{call.status.replaceAll('-',' ')}</Badge></dd></div></dl>
    {call.contactName&&<p className="review-peer-number">{callParticipant(call)}</p>}
    {review.transferredTo&&<p className="review-peer-number">Transferred to {review.transferredTo}</p>}
    {target&&<CallTexts number={target.phone} name={call.contactName??null}/>}
    {missed&&target&&<Button asChild variant="info-soft" disabled={dirty||followUpDirty}><Link href={`/console?callback=${call.callSid}`} aria-disabled={dirty||followUpDirty} onClick={event=>{if(dirty||followUpDirty)event.preventDefault();}}>Open callback dialer</Link></Button>}
    {missed&&!target&&<p className="review-message">This caller&apos;s number is private or outside supported callback countries. You can still save a follow-up note.</p>}
    <Tabs value={detailTab} onValueChange={setDetailTab} className="review-tabs"><TabsList variant="line" aria-label="Call details"><TabsTrigger value="recording">Recording</TabsTrigger><TabsTrigger value="outcome">Outcome & follow-up</TabsTrigger><TabsTrigger value="quality">Quality review</TabsTrigger></TabsList>
    <TabsContent value="outcome" forceMount><FollowUpEditor callSid={call.callSid} onDirtyChange={setFollowUpDirty} missed={missed}/></TabsContent>
    <TabsContent value="recording" forceMount>
    <div className="review-section-title"><h3>Recordings</h3><span>{loading ? "Checking availability…" : `${review.recordings.length} recording${review.recordings.length === 1 ? "" : "s"}`}</span></div>
    {loading && review.recordings.length===0 && <div className="grid gap-3" role="status" aria-label="Checking recording availability"><Skeleton className="h-16 w-full rounded-lg"/><Skeleton className="h-3 w-44 max-w-full"/></div>}
    {!loading && review.recordings.length === 0 && <div className="review-no-audio"><Badge variant="neutral">No recording</Badge><p>Unrecorded calls cannot be recovered. For future calls, confirm consent and use Start recording in the dialer.</p></div>}
    {review.recordings.map((recording) => <div key={recording.sid}><RecordingPlayer enhanced recording={recording}
      bookmarks={bookmarks.filter((item) => item.recordingSid === recording.sid)}
      onBookmark={(seconds) => {
        if (saving) return;
        if (bookmarks.length >= 50) { setMessage("This call already has 50 bookmarks."); return; }
        setBookmarks((previous) => [...previous,{id:crypto.randomUUID(),recordingSid:recording.sid,seconds:Math.min(seconds,recording.duration),note:""}]); changed();
      }} onDelete={async () => {
        try {
          const response = await fetch(`/api/voice/recordings/${recording.sid}`,{method:"DELETE"});
          const data = await response.json();
          await refresh();
          if (!response.ok) throw new Error(data.error || "Recording deletion could not be confirmed.");
          if (mounted.current) setMessage("Recording deleted. Your notes and rating remain saved separately.");
        } catch (issue) { if (mounted.current) setMessage(issue instanceof Error ? issue.message : "Delete failed."); }
      }}/>{recording.status==="completed"&&!recording.deletedAt&&<CallInsights recordingSid={recording.sid}/>}</div>)}
    </TabsContent><TabsContent value="quality" forceMount><div className="review-section-title"><h3><Star size={18}/> Quality review</h3><Badge variant={dirty?'warning':'info'}>{dirty ? "Unsaved changes" : "Personal notes"}</Badge></div>
    <Label className="review-field">Call quality<Select value={rating===null ? "unrated" : String(rating)} disabled={saving} onValueChange={value=>{setRating(value==="unrated" ? null : Number(value));changed();}}>
      <SelectTrigger aria-label="Call quality"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="unrated">Not rated</SelectItem>{[1,2,3,4,5].map((value) => <SelectItem key={value} value={String(value)}>{value} / 5{value === 1 ? " — Poor" : value === 5 ? " — Excellent" : ""}</SelectItem>)}</SelectContent></Select></Label>
    <Label className="review-field">Review notes<Textarea value={notes} maxLength={10000} rows={5} disabled={saving} placeholder="What went well? What would you change next time?" onChange={(event) => { setNotes(event.target.value); changed(); }}/></Label>
    {bookmarks.length > 0 && <div className="review-bookmarks"><h3><Bookmark size={15}/> Bookmarked moments</h3>{bookmarks.map((bookmark,index) => <div key={bookmark.id}>
      <span>{Math.floor(bookmark.seconds/60)}:{String(bookmark.seconds%60).padStart(2,"0")}</span><Input aria-label={`Note for bookmark ${index+1}`} value={bookmark.note} maxLength={500} disabled={saving} placeholder="Why this moment matters" onChange={(event) => { setBookmarks((previous) => previous.map((item) => item.id === bookmark.id ? {...item,note:event.target.value} : item)); changed(); }}/>
      <Button variant="ghost" type="button" className="review-icon-button" disabled={saving} aria-label={`Remove bookmark ${index+1}`} onClick={() => { setBookmarks((previous) => previous.filter((item) => item.id !== bookmark.id)); changed(); }}><X size={15}/></Button>
    </div>)}</div>}
    </TabsContent></Tabs>{(detailTab==='quality'||dirty)&&<div className="review-save-row"><Button type="button" className="history-save-review" disabled={!dirty || saving} onClick={async () => {
      setSaving(true); setMessage("");
      try {
        const response = await fetch(`/api/voice/reviews/${call.callSid}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({notes,rating,bookmarks})});
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Review was not saved.");
        if (!mounted.current) return;
        setDirty(false); onUpdated({...review,notes,rating,bookmarks}); setMessage("Review saved.");
      } catch (issue) { if (mounted.current) setMessage(issue instanceof Error ? issue.message : "Your review could not be saved."); }
      finally { if (mounted.current) setSaving(false); }
    }}><Save size={16}/>{saving ? "Saving…" : "Save review"}</Button><span>{notes.length.toLocaleString()} / 10,000</span></div>}
    <p className="review-feedback" role="status" aria-live="polite">{message}</p>
    <div className="terminal-call-reference">CALL REFERENCE <code>{call.callSid}</code></div>
  </section>;
}
