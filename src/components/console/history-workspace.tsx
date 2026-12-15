"use client";
import {historyViews,missedIncomingCall,type HistoryView} from "@/lib/history-view";
import {callParticipant} from "@/lib/call-participant";
import {Label} from "@/components/ui/label";
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select";
import {WorkspaceSkeleton} from '@/components/console/workspace-skeleton';
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { Input } from '@/components/ui/input';
import './history-workspace.css';
import {WorkspaceMetric} from './workspace-metric';
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, Headphones, Phone, PhoneIncoming, PhoneOutgoing, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { CallReviewPanel } from "@/components/console/call-review-panel";
import type { CallReview } from "@/lib/review-types";

export function HistoryWorkspace({ configured,initialCall,initialError,initialView='all' }: { configured:boolean;initialCall?:CallReview;initialError?:string;initialView?:HistoryView }) {
  const [view,setView]=useState<HistoryView>(initialView);
  const [items,setItems] = useState<CallReview[]>(initialCall ? [initialCall] : []);
  const [selected,setSelected] = useState<string | null>(initialCall?.callSid ?? null);
  const [nextCursor,setNextCursor] = useState<string | null>(null);
  const [loading,setLoading] = useState(configured);
  const [syncing,setSyncing] = useState(false);
  const [error,setError] = useState(initialError ?? "");
  const [dirty,setDirty] = useState(false);
  const [pendingCall,setPendingCall] = useState<string | null>(null);
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState('all');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [mobileDetail,setMobileDetail]=useState(!!initialCall);
  const [pendingBack,setPendingBack]=useState(false);
  const [detailVersion,setDetailVersion]=useState(0);
  const detailHeading=useRef<HTMLHeadingElement>(null);
  const listHeading=useRef<HTMLHeadingElement>(null);
  const lastMobileDetail=useRef(mobileDetail);
  useEffect(()=>{if(lastMobileDetail.current===mobileDetail)return;lastMobileDetail.current=mobileDetail;if(window.matchMedia('(max-width: 760px)').matches){(mobileDetail?detailHeading:listHeading).current?.focus();}},[mobileDetail]);
  const load = useCallback(async (cursor?:string,signal?:AbortSignal) => {
    const response = await fetch(`/api/voice/history?view=${view}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,{cache:"no-store",signal});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Call history could not be loaded.");
    if (signal?.aborted) return [];
    setItems((previous) => cursor ? [...previous,...data.items.filter((item:CallReview) => !previous.some((old) => old.callSid === item.callSid))]
      : view==='all' && initialCall && !data.items.some((item:CallReview)=>item.callSid===initialCall.callSid) ? [initialCall,...data.items] : data.items);
    setNextCursor(data.nextCursor);
    setSelected((previous) => previous ?? data.items[0]?.callSid ?? null);
    return data.items as CallReview[];
  },[initialCall,view]);
  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    async function initialize() {
      try {
        const existing = await load(undefined,controller.signal);
        if (view==='all' && existing.length === 0 && !controller.signal.aborted) {
          setSyncing(true);
          const response = await fetch("/api/voice/history/sync",{method:"POST",signal:controller.signal});
          if (!response.ok) throw new Error("Recent Twilio calls could not be synced. You can retry below.");
          await load(undefined,controller.signal);
        }
      } catch (issue) { if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : "Call history is unavailable."); }
      finally { if (!controller.signal.aborted) { setLoading(false); setSyncing(false); } }
    }
    void initialize();
    return () => controller.abort();
  },[configured,load,view]);

  const current = items.find((item) => item.callSid === selected);
  const failed=(call:CallReview)=>['failed','busy','no-answer','canceled'].includes(call.status);
  const completed=items.filter(call=>call.status==='completed').length;
  const failedCount=items.filter(failed).length;
  const connected=items.filter(call=>call.status==='completed');
  const average=connected.length?Math.round(connected.reduce((sum,call)=>sum+call.duration,0)/connected.length):0;
  const visible=items.filter(call=>(status==='all'||(status==='completed'?call.status==='completed':failed(call)))&&[call.contactName,callParticipant(call),call.callSid].some(value=>value?.toLowerCase().includes(query.trim().toLowerCase())));
  const groups=new Map<string,CallReview[]>();
  for(const call of visible){const date=new Date(call.startedAt),key=date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});groups.set(key,[...(groups.get(key)||[]),call]);}
  function chooseCall(sid:string){if(dirty&&sid!==selected){setPendingCall(sid);return;}setSelected(sid);setMobileDetail(true);}
  async function syncCalls(){setSyncing(true);setError('');try{const response=await fetch('/api/voice/history/sync',{method:'POST'});const data=await response.json();if(!response.ok)throw Error(data.error||'Sync failed.');await load();}catch(issue){setError(issue instanceof Error?issue.message:'Sync failed.');}finally{setSyncing(false);}}
  return <div className="history-page history-redesign shell" data-mobile-detail={mobileDetail}>
    <header className="history-hero"><svg className="history-hero-wave" viewBox="0 0 1000 240" fill="none" aria-hidden="true">{Array.from({length:22},(_,index)=><path key={index} d={`M0 ${210-index*2} C160 ${170-index*3},160 ${5+index*2},330 ${105+index*2} S510 ${230-index*2},660 ${80+index*2} S820 ${115+index*2},1000 ${55+index*2}`} stroke="currentColor" strokeWidth="1"/>)}</svg><div className="history-hero-copy"><p className="history-kicker">YOUR CONVERSATIONS, IN FOCUS</p><h1>Call history</h1><p>Listen back, review quality, and make the next conversation better.</p></div>
    </header>
    <section className="history-stats" aria-label="Statistics for loaded calls">{[{label:'Total calls',value:items.length,icon:Phone,tone:'blue',detail:'All loaded calls'},{label:'Completed',value:completed,icon:CheckCircle2,tone:'green',detail:items.length?`${Math.round(completed/items.length*100)}% completion rate`:'No completed calls yet'},{label:'Failed / unanswered',value:failedCount,icon:X,tone:'red',detail:items.length?`${Math.round(failedCount/items.length*100)}% of loaded calls`:'No failed calls yet'},{label:'Avg. duration',value:connected.length?`${Math.floor(average/60)}m ${average%60}s`:'--',icon:Clock3,tone:'violet',detail:'Per completed call'}].map(metric=><WorkspaceMetric key={metric.label} label={metric.label} value={loading?'--':metric.value} icon={<metric.icon/>} footer={metric.detail} tone={metric.tone}/>)}</section>
    {error&&<p className="review-message" role="alert">{error}</p>}
    <div className="history-grid">
      <aside className="history-browser" aria-label="Call history">
        <div className="history-browser-heading"><div><h2 ref={listHeading} tabIndex={-1}>All conversations <span>({items.length})</span></h2><p>{view==='all'?'Your recent calling activity':historyViews.find(option=>option.value===view)?.label} / Loaded calls</p></div><div><Button variant="outline" size="icon" aria-label="Filter conversations" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={17}/></Button><Button variant="outline" size="icon" aria-label="Sync recent calls" disabled={!configured||syncing||loading||dirty} onClick={()=>void syncCalls()}><RefreshCw size={17} className={syncing?'animate-spin':''}/></Button></div></div>
        <div className="history-search"><Search size={18}/><Input aria-label="Search loaded calls" placeholder="Search by number, contact, or reference..." value={query} disabled={dirty} onChange={event=>setQuery(event.target.value)}/></div>
        {filtersOpen&&<div className="history-extra-filters"><Label htmlFor="history-view">Call direction</Label><Select value={view} disabled={!configured||loading||syncing||dirty} onValueChange={value=>{setView(value as HistoryView);setItems([]);setSelected(null);setNextCursor(null);setLoading(true);setError('');}}><SelectTrigger id="history-view"><SelectValue/></SelectTrigger><SelectContent>{historyViews.map(option=><SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select><p>Search and counts apply to calls loaded in this view.</p></div>}
        <div className="history-chips" role="group" aria-label="Filter loaded calls by status">{[{value:'all',label:'All calls',count:items.length},{value:'completed',label:'Completed',count:completed},{value:'failed',label:'Failed / unanswered',count:failedCount}].map(filter=><Button variant="ghost" key={filter.value} aria-pressed={status===filter.value} disabled={dirty} onClick={()=>setStatus(filter.value)}>{filter.label} <span>({filter.count})</span></Button>)}</div>
        {dirty&&<p className="history-editing-note">Save your changes before filtering or refreshing.</p>}
        <div className="history-list">
          {loading&&items.length===0?<WorkspaceSkeleton variant="detail" label={syncing?'Syncing recent calls':'Loading conversations'}/>:!configured?<div className="history-empty"><Headphones size={28}/><h3>Your review desk is almost ready.</h3><p>Call review storage has not been connected. You can still use the dialer.</p></div>:visible.length===0?<div className="history-empty"><PhoneOutgoing size={28}/><h3>{query?'No matching conversations.':items.length?'No calls in this view.':'Your next conversation starts here.'}</h3><p>{query?'Try another name or number. Load more calls to search further back.':'Completed and attempted calls appear here, with or without a recording.'}</p></div>:Array.from(groups,([date,calls])=><section className="history-date-group" key={date}><h3><CalendarDays size={16}/>{date}</h3>{calls.map(call=><Button variant="ghost" key={call.callSid} className={`history-call${call.callSid===selected?' history-call-selected':''}`} aria-pressed={call.callSid===selected} onClick={()=>chooseCall(call.callSid)}><span className={`history-peer-icon ${call.contactName?'history-peer-initials':failed(call)?'history-peer-failed':''}`}>{call.contactName?call.contactName.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join(''):call.direction==='inbound'?<PhoneIncoming size={20}/>:<PhoneOutgoing size={20}/>}</span><span className="history-call-copy"><strong>{call.contactName||callParticipant(call)||'Unknown caller'}</strong><span>{call.direction==='inbound'?'Incoming':'Outgoing'}<span aria-hidden="true">{"\u00b7"}</span><span className={failed(call)?'history-status-failed':call.status==='completed'?'history-status-completed':'history-status-other'}>{missedIncomingCall(call)?'Missed':call.status.replaceAll('-',' ')}</span></span></span><span className="history-call-time"><time dateTime={call.startedAt}>{new Date(call.startedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time><span><Clock3 size={12}/>{Math.floor(call.duration/60)}:{String(call.duration%60).padStart(2,'0')}</span></span><ArrowUpRight size={14} className="history-call-arrow"/></Button>)}</section>)}
          {nextCursor&&<Button variant="outline" className="history-load-more" disabled={loading} onClick={async()=>{setLoading(true);setError('');try{await load(nextCursor);}catch{setError('More calls could not be loaded.');}finally{setLoading(false);}}}>{loading?'Loading...':'Load more conversations'}</Button>}
        </div>
        <Button asChild className="history-open-dialer"><Link href="/console"><Phone size={17}/>Open dialer<ArrowUpRight size={15}/></Link></Button>
      </aside>
      <div className="history-detail"><div className="history-mobile-back"><Button variant="ghost" size="icon" aria-label="Back to call history" onClick={()=>{if(dirty){setPendingBack(true);return;}setMobileDetail(false);}}><ArrowLeft size={22}/></Button><h2 ref={detailHeading} tabIndex={-1}>Call details</h2></div>{current?<CallReviewPanel key={`${current.callSid}-${detailVersion}`} call={current} onDirtyChange={setDirty} onUpdated={updated=>setItems(previous=>previous.map(item=>item.callSid===updated.callSid?updated:item))}/>:<div className="history-detail-placeholder"><span><Headphones size={32}/></span><h2>A closer look at every conversation.</h2><p>Select a call to play its recording, review the quality, or plan your next follow-up.</p></div>}</div>
    </div>
    <p className="history-footnote">Only your operator account can access these reviews. Dates and times use your browser’s timezone. Recording starts only after you confirm participant consent.</p>
    <AlertDialog open={pendingCall !== null || pendingBack} onOpenChange={(open) => { if (!open) {setPendingCall(null);setPendingBack(false);} }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Discard unsaved review changes?</AlertDialogTitle>
          <AlertDialogDescription>Your latest edits have not been saved. Stay on this call to save them, or discard them to continue.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => { setDirty(false); if(pendingBack){setDetailVersion(value=>value+1);setMobileDetail(false);setPendingBack(false);}else{setSelected(pendingCall);setMobileDetail(true);} setPendingCall(null); }}>Discard changes</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
