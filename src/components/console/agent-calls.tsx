'use client';
import {useCallback,useEffect,useState} from 'react';
import {PhoneIncoming,RefreshCw,UploadCloud} from 'lucide-react';
import {Accordion,AccordionContent,AccordionItem,AccordionTrigger} from '@/components/ui/accordion';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {AgentEmpty,AgentRowsLoading} from '@/components/console/agent-empty';
import {AgentTranscript,type Teach} from '@/components/console/agent-transcript';
import type {AgentCall,AgentRecord,AnswerMode} from '@/lib/agent-values';
import {outcomeLabels,type InsightOutcome} from '@/lib/insight-values';

const labels:Record<string,string>={connecting:'Connecting',active:'On the call',completed:'Handled by AI',handoff:'Passed to you',failed:'AI could not connect'};
const length=(seconds:number)=>seconds<60?`${seconds} sec`:`${Math.floor(seconds/60)} min ${seconds%60} sec`;
export function AgentCalls({agent,name,busy,onTeach,onPublish,onAnswer}:{agent:AgentRecord;name:string;busy:boolean;onTeach:Teach;onPublish:()=>void;onAnswer:(mode:AnswerMode)=>void}){
  const agentId=agent.id,published=agent.publishedVersion!==null;
  const [calls,setCalls]=useState<AgentCall[]|null>(null),[error,setError]=useState(''),[refreshing,setRefreshing]=useState(false);
  const load=useCallback(async()=>{
    try{const response=await fetch('/api/agents/calls',{cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error);setCalls(data.calls.filter((item:AgentCall)=>item.agentId===agentId));setError('');}
    catch(issue){setError(issue instanceof Error&&issue.message?issue.message:'Calls could not be loaded.');}
  },[agentId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the first load fetches from the server
  useEffect(()=>{void load();},[load]);
  const refresh=async()=>{setRefreshing(true);await load();setRefreshing(false);};
  return <div className="agents-form"><div className="agents-section-head"><div><h3>Calls</h3><p>Calls {name} answered, with transcripts and summaries. They are deleted on the same schedule as recordings.</p></div>{published&&<Button variant="info-soft" size="sm" disabled={refreshing} onClick={()=>void refresh()}><RefreshCw className={refreshing?'motion-safe:animate-spin':undefined} aria-hidden="true"/>{refreshing?'Refreshing…':'Refresh'}</Button>}</div>
    {error?<p role="alert" className="agents-inline-error">{error}</p>:!calls?<AgentRowsLoading label="Loading calls"/>:!calls.length?(
      !published?<AgentEmpty icon={PhoneIncoming} title={`${name} isn't taking calls yet`} action={<Button className="agents-primary" disabled={busy} onClick={onPublish}><UploadCloud aria-hidden="true"/>Publish {name}</Button>}>Publish first, then choose which calls to answer. Nothing is answered until you do both.</AgentEmpty>
      :agent.answerMode==='off'?<AgentEmpty icon={PhoneIncoming} title={`${name} is ready to answer`} action={<div className="agents-empty-actions"><Button className="agents-primary" disabled={busy} onClick={()=>onAnswer('always')}>Answer every call</Button><Button variant="outline" disabled={busy} onClick={()=>onAnswer('missed')}>Only calls I miss</Button></div>}>Choose which calls {name} picks up. You can change this at any time under Phone calls.</AgentEmpty>
      :<AgentEmpty icon={PhoneIncoming} title="No calls yet">{agent.answerMode==='always'?`Ring your number to try it. ${name} picks up straight away.`:`Ring your number and let it go unanswered. ${name} picks up after your browser stops ringing.`} Then press Refresh to see the transcript here.</AgentEmpty>):
    <Accordion type="single" collapsible className="agents-rows">{calls.map(item=><AccordionItem key={item.callSid} className="agents-row-card" value={item.callSid}><AccordionTrigger><span className="agents-call"><strong>{item.contactName||item.from||'Unknown caller'}</strong><span>{new Date(item.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})} · {length(item.duration)}</span><span className="agents-call-tags"><Badge variant={item.status==='failed'?'destructive':'secondary'}>{labels[item.status]??item.status}</Badge>{item.outcome&&item.outcome in outcomeLabels&&<Badge variant="outline">{outcomeLabels[item.outcome as InsightOutcome]}</Badge>}</span></span></AccordionTrigger>
      <AccordionContent><div className="agents-form">{item.summary&&<div className="agents-preview"><strong>Summary</strong><p>{item.summary}</p>{item.actionItems.length>0&&<ul>{item.actionItems.map(action=><li key={action}>{action}</li>)}</ul>}</div>}
        {item.transcript.length?<AgentTranscript turns={item.transcript} onTeach={onTeach}/>:<p className="agents-hint">Nothing was said on this call.</p>}</div></AccordionContent></AccordionItem>)}</Accordion>}</div>;
}
