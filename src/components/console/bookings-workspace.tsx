'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Bot,CalendarCheck,CalendarClock,CalendarPlus,CircleAlert,History,Inbox,RefreshCw} from 'lucide-react';
import {Alert,AlertDescription,AlertTitle} from '@/components/ui/alert';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {AgentEmpty,AgentRowsLoading} from '@/components/console/agent-empty';
import {AddBookingDialog,ScheduleDialog,type NewBookingInput} from '@/components/console/booking-dialog';
import type {AgentRecord} from '@/lib/agent-values';
import {spokenDate,spokenTime,zonedParts,type Booking,type BookingView} from '@/lib/booking-values';
import './agents-workspace.css';
import './bookings-workspace.css';

async function call<T>(url:string,method='GET',body?:unknown):Promise<T>{
  let response:Response;
  try{response=await fetch(url,{method,cache:'no-store',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});}
  catch{throw new Error('VeilCall could not be reached. Check your connection and try again.');}
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Something went wrong. Please try again.');
  return data as T;
}
const message=(issue:unknown)=>issue instanceof Error?issue.message:'Something went wrong. Please try again.';
const when=(booking:Booking)=>booking.startsAt?zonedParts(new Date(booking.startsAt),booking.timezone):null;

export function BookingsWorkspace({available}:{available:boolean}){
  const [view,setView]=useState<BookingView>('upcoming'),[items,setItems]=useState<Booking[]|null>(null),[agents,setAgents]=useState<AgentRecord[]|null>(null);
  const [error,setError]=useState(''),[dialogError,setDialogError]=useState(''),[busy,setBusy]=useState(false),[refreshing,setRefreshing]=useState(false);
  const [adding,setAdding]=useState(false),[moving,setMoving]=useState<Booking|null>(null),[cancelling,setCancelling]=useState<Booking|null>(null);
  const latest=useRef(0);
  const load=useCallback(async(target:BookingView)=>{
    const turn=++latest.current;
    try{const data=await call<{bookings:Booking[]}>(`/api/bookings?view=${target}`);if(turn===latest.current){setItems(data.bookings);setError('');}}
    catch(issue){if(turn===latest.current)setError(message(issue));}
  },[]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- each view is fetched from the server
  useEffect(()=>{if(available)void load(view);},[available,load,view]);
  useEffect(()=>{if(available)void call<{agents:AgentRecord[]}>('/api/agents').then(data=>setAgents(data.agents)).catch(()=>setAgents([]));},[available]);
  const change=(next:string)=>{setItems(null);setError('');setView(next as BookingView);};
  const refresh=async()=>{setRefreshing(true);await load(view);setRefreshing(false);};
  async function act(run:()=>Promise<unknown>,done:()=>void){
    setBusy(true);setDialogError('');
    try{await run();done();await load(view);}catch(issue){setDialogError(message(issue));}finally{setBusy(false);}
  }
  const title=<div className="history-title"><div><p className="dialer-eyebrow"><span className="dialer-blink"/> VEILCALL / BOOKINGS</p><h1>Bookings</h1><p>Appointments your AI agents book, and requests waiting for you to confirm.</p></div>
    {available&&<Button className="agents-primary" disabled={!agents?.some(bookable)} onClick={()=>{setDialogError('');setAdding(true);}}><CalendarPlus aria-hidden="true"/>Add booking</Button>}</div>;
  if(!available)return <div className="contacts-page agents-page shell">{title}<div className="history-empty"><h2>Bookings aren&apos;t available yet.</h2><p>They come with AI agents, which are being prepared for customer workspaces.</p></div></div>;
  const setUp=agents&&!agents.some(bookable);
  const empty=setUp?<AgentEmpty icon={Bot} title="No agent takes bookings yet" action={<Button asChild className="agents-primary"><Link href="/console/agents">Open AI agents</Link></Button>}>Open an agent, choose Bookings, then add your services and opening hours.</AgentEmpty>
    :view==='upcoming'?<AgentEmpty icon={CalendarCheck} title="Nothing booked yet">When an agent books a caller in, it appears here straight away.</AgentEmpty>
    :view==='requests'?<AgentEmpty icon={Inbox} title="No requests waiting">When a caller asks for something you need to confirm, it appears here.</AgentEmpty>
    :<AgentEmpty icon={History} title="No past bookings">Finished and cancelled bookings move here.</AgentEmpty>;
  return <div className="contacts-page agents-page shell">{title}
    <section className="agents-panel bookings-panel"><Tabs value={view} onValueChange={change} className="agents-tabs">
      <div className="bookings-bar"><div className="agents-tab-scroll"><TabsList><TabsTrigger value="upcoming">Upcoming</TabsTrigger><TabsTrigger value="requests">Requests</TabsTrigger><TabsTrigger value="past">Past</TabsTrigger></TabsList></div>
        <Button variant="info-soft" size="sm" disabled={refreshing} onClick={()=>void refresh()}><RefreshCw className={refreshing?'animate-spin':''} aria-hidden="true"/>Refresh</Button></div>
      <TabsContent value={view} className="agents-form">
        {error&&<Alert variant="destructive"><CircleAlert aria-hidden="true"/><AlertTitle>Bookings could not be loaded</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
        {!items?!error&&<AgentRowsLoading label="Loading bookings"/>:!items.length?empty:<ul className="bookings-list">{items.map((item,index)=>{
          const at=when(item),previous=index?when(items[index-1]):null;
          return <li key={item.id}>{view==='upcoming'&&at&&at.date!==previous?.date&&<h2 className="bookings-day">{spokenDate(at.date)}</h2>}
            <article className="bookings-card"><div className="bookings-time">{at?<><strong>{spokenTime(at.time)}</strong><span>{view==='past'?spokenDate(at.date):`${item.minutes} min`}</span></>:<><CalendarClock size={20} aria-hidden="true"/><span>Not set</span></>}</div>
              <div className="bookings-main"><h3>{item.customerName}<Badge variant={item.status==='confirmed'?'success':item.status==='requested'?'pending':'neutral'}>{{confirmed:view==='past'?'Finished':'Booked',requested:'Needs your reply',cancelled:'Cancelled'}[item.status]}</Badge>{item.demo&&<Badge variant="info">Demo</Badge>}</h3>
                <p>{item.service}{item.business&&` · ${item.business}`}</p>
                {item.requestedFor&&<p><strong>Asked for:</strong> {item.requestedFor}</p>}
                {item.details.length>0&&<dl>{item.details.map(detail=><div key={detail.label}><dt>{detail.label}</dt><dd>{detail.value}</dd></div>)}</dl>}
                <span className="bookings-meta">{item.phone&&<a href={`tel:${item.phone}`}>{item.phone}</a>}<span>{item.source==='ai'?'Taken by AI':'Added by you'}</span><span>{item.timezone.replaceAll('_',' ')}</span></span></div>
              {item.status!=='cancelled'&&view!=='past'&&<div className="bookings-actions"><Button size="sm" variant={item.status==='requested'?'default':'outline'} className={item.status==='requested'?'agents-primary':undefined} onClick={()=>{setDialogError('');setMoving(item);}}>{item.status==='requested'?'Confirm':'Move'}</Button>
                <Button size="sm" variant="ghost" onClick={()=>{setDialogError('');setCancelling(item);}}>{item.status==='requested'?'Decline':'Cancel'}</Button></div>}</article></li>;})}</ul>}
      </TabsContent></Tabs></section>
    {adding&&agents&&<AddBookingDialog agents={agents.filter(bookable)} busy={busy} error={dialogError} onClose={()=>setAdding(false)} onSave={(input:NewBookingInput)=>void act(()=>call('/api/bookings','POST',input),()=>setAdding(false))}/>}
    {moving&&<ScheduleDialog key={moving.id} booking={moving} busy={busy} error={dialogError} onClose={()=>setMoving(null)} onSave={(date,time)=>void act(()=>call(`/api/bookings/${moving.id}`,'PATCH',{action:'schedule',revision:moving.revision,date,time}),()=>setMoving(null))}/>}
    <AlertDialog open={!!cancelling} onOpenChange={open=>{if(!open&&!busy)setCancelling(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{cancelling?.status==='requested'?'Decline this request?':'Cancel this booking?'}</AlertDialogTitle><AlertDialogDescription>{cancelling?.service} for {cancelling?.customerName}. VeilCall doesn&apos;t tell the customer, so let them know yourself.</AlertDialogDescription></AlertDialogHeader>
      {dialogError&&<p role="alert" className="agents-inline-error">{dialogError}</p>}
      <AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={busy} onClick={event=>{event.preventDefault();const item=cancelling!;void act(()=>call(`/api/bookings/${item.id}`,'PATCH',{action:'cancel',revision:item.revision}),()=>setCancelling(null));}}>{busy?'Saving…':cancelling?.status==='requested'?'Decline request':'Cancel booking'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
const bookable=(agent:AgentRecord)=>agent.draft.bookings.mode!=='off'&&agent.draft.bookings.services.length>0;
