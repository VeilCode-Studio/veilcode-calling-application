"use client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ArrowUpRight,Check,Clock3,Mic,Phone,RefreshCw,Search,Users,X} from 'lucide-react';
import {Card,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {callbackTarget,callParticipant} from '@/lib/call-participant';
import {statusPillVariant} from '@/lib/status-pill';
import type {CallReview} from '@/lib/review-types';
import type {Contact} from '@/lib/contact-types';

export function DialerActivity({enabled,paid,recordingEnabled}:{enabled:boolean;paid:boolean;recordingEnabled:boolean}){
  const [tab,setTab]=useState('recent');
  const [recent,setRecent]=useState<CallReview[]>([]),[contacts,setContacts]=useState<Contact[]>([]);
  const [search,setSearch]=useState(''),[submitted,setSubmitted]=useState('');
  const [loading,setLoading]=useState(enabled),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    async function load(){try{const response=await fetch(tab==='recent'?'/api/voice/history':`/api/contacts?search=${encodeURIComponent(submitted)}`,{cache:'no-store',signal:controller.signal});const data=await response.json();if(!response.ok)throw Error(data.error||'This list could not be loaded.');if(controller.signal.aborted)return;if(tab==='recent')setRecent(data.items);else setContacts(data.items);setError('');}catch(issue){if(!controller.signal.aborted)setError(issue instanceof Error?issue.message:'This list is temporarily unavailable.');}finally{if(!controller.signal.aborted)setLoading(false);}}
    void load();return()=>controller.abort();
  },[enabled,tab,submitted,revision]);
  useEffect(()=>{const update=(event:Event)=>{if((event as CustomEvent<boolean>).detail===false&&document.visibilityState==='visible')setRevision(value=>value+1);};window.addEventListener('veilcall:outbound',update);return()=>window.removeEventListener('veilcall:outbound',update);},[]);
  const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('');
  const allowed=(country:string)=>!paid||['GB','AU'].includes(country);
  return <Card className="dialer-activity" aria-label="Recent calls and contacts"><Tabs value={tab} onValueChange={value=>{setTab(value);setLoading(enabled);setError('');}}><TabsList aria-label="Choose calls or contacts"><TabsTrigger value="recent"><Clock3 size={17}/>Recent calls</TabsTrigger><TabsTrigger value="contacts"><Users size={17}/>Contacts</TabsTrigger></TabsList><CardContent>
    <div className="dialer-activity-heading"><h2>{tab==='recent'?'Recent calls':'Your contacts'}</h2><Button asChild variant="link" size="sm"><Link href={tab==='recent'?'/console/history':'/console/contacts'}>View all<ArrowUpRight size={13}/></Link></Button></div>
    {!enabled?<p className="dialer-activity-empty">Your saved calls and contacts will appear here once storage is connected.</p>:<>
      {error&&<div className="dialer-activity-error" role="alert"><p>{error}</p><Button variant="outline" size="sm" onClick={()=>{setLoading(true);setRevision(value=>value+1);}} disabled={loading}><RefreshCw size={13}/>Retry</Button></div>}
      <TabsContent value="recent">{loading?<div className="dialer-activity-skeleton" role="status" aria-label="Loading recent calls">{[0,1,2,3].map(key=><div key={key}><Skeleton className="size-9 rounded-xl"/><div><Skeleton className="h-3 w-28"/><Skeleton className="mt-2 h-2 w-24"/></div></div>)}</div>:recent.length===0&&!error?<div className="dialer-activity-empty"><Clock3 size={27}/><h3>Your conversations start here.</h3><p>Recent calls will appear here after you start calling.</p></div>:<ul className="dialer-activity-list">{recent.slice(0,5).map((call,index)=>{const target=callbackTarget(call),canDial=target&&allowed(target.country);return <li key={call.callSid}><Link href={canDial?`/console?callback=${call.callSid}`:`/console/history?call=${call.callSid}`} aria-label={canDial?`Fill dialer with ${call.contactName||callParticipant(call)}`:`Review call with ${call.contactName||callParticipant(call)}`}><span className={`dialer-person-symbol dialer-person-${index%3}`}>{call.contactName?initials(call.contactName):<Phone size={18}/>}</span><span className="dialer-person-copy"><strong>{call.contactName||callParticipant(call)||'Unknown caller'}</strong><span>{call.contactName?callParticipant(call):call.direction==='inbound'?'Incoming call':'Outgoing call'}</span></span><time dateTime={call.startedAt}>{new Date(call.startedAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time><Badge variant={statusPillVariant(call.status)}>{call.status==='completed'?<Check size={11}/>:['failed','busy','no-answer','canceled'].includes(call.status)?<X size={11}/>:null}{call.status.replaceAll('-',' ')}</Badge></Link></li>;})}</ul>}</TabsContent>
      <TabsContent value="contacts"><form className="dialer-contact-search" onSubmit={event=>{event.preventDefault();if(submitted===search.trim()){setRevision(value=>value+1);}else setSubmitted(search.trim());setLoading(true);}}><Input aria-label="Search contacts" placeholder="Find a name, company or number" value={search} onChange={event=>setSearch(event.target.value)} maxLength={120}/><Button variant="outline" size="icon" aria-label="Search contacts" type="submit" disabled={loading}><Search size={16}/></Button></form>{loading?<div role="status" aria-label="Loading contacts"><Skeleton className="h-14 w-full rounded-xl"/><Skeleton className="mt-3 h-14 w-full rounded-xl"/></div>:contacts.length===0&&!error?<div className="dialer-activity-empty"><Users size={27}/><h3>{submitted?'No matching contacts.':'Keep your people close.'}</h3><p>{submitted?'Try another name or phone number.':'Save a contact to quickly fill the dialer next time.'}</p><Button asChild variant="outline" size="sm"><Link href="/console/contacts">Manage contacts</Link></Button></div>:<ul className="dialer-activity-list">{contacts.slice(0,5).map((contact,index)=>{const available=!contact.doNotCall&&allowed(contact.country);const content=<><span className={`dialer-person-symbol dialer-person-${index%3}`}>{initials(contact.name)}</span><span className="dialer-person-copy"><strong>{contact.name}</strong><span>{contact.phone}</span></span>{!available?<Badge variant={contact.doNotCall?'warning':'neutral'}>{contact.doNotCall?'Do not call':'Route unavailable'}</Badge>:<ArrowUpRight size={15}/>}</>;return <li key={contact.id}>{available?<Link href={`/console?contact=${contact.id}`} aria-label={`Fill dialer with ${contact.name}`}>{content}</Link>:<div className="dialer-contact-unavailable">{content}</div>}</li>;})}</ul>}</TabsContent>
    </>}
    <div className="dialer-recording-card"><span><Mic size={20}/></span><div><h3>{recordingEnabled?'Call recording available':'Review your conversations'}</h3><p>{recordingEnabled?'After the recipient answers, confirm their consent and select Start recording.':'Existing recordings, reviews and call outcomes are available in your call history.'}</p><Button asChild variant="link" size="sm"><Link href="/console/history">Open Call history<ArrowUpRight size={14}/></Link></Button></div></div><p className="dialer-activity-hint">Selecting a person fills the dialer. You decide when to place the call.</p>
  </CardContent></Tabs></Card>;
}
