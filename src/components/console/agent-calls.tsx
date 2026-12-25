'use client';
import {useCallback,useEffect,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {Accordion,AccordionContent,AccordionItem,AccordionTrigger} from '@/components/ui/accordion';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {AgentTranscript,type Teach} from '@/components/console/agent-transcript';
import type {AgentCall} from '@/lib/agent-values';
import {outcomeLabels,type InsightOutcome} from '@/lib/insight-values';

const labels:Record<string,string>={connecting:'Connecting',active:'On the call',completed:'Handled by AI',handoff:'Passed to you',failed:'AI could not connect'};
const length=(seconds:number)=>seconds<60?`${seconds} sec`:`${Math.floor(seconds/60)} min ${seconds%60} sec`;
export function AgentCalls({agentId,onTeach}:{agentId:string;onTeach:Teach}){
  const [calls,setCalls]=useState<AgentCall[]|null>(null),[error,setError]=useState('');
  const load=useCallback(async()=>{
    try{const response=await fetch('/api/agents/calls',{cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error);setCalls(data.calls.filter((item:AgentCall)=>item.agentId===agentId));setError('');}
    catch(issue){setError(issue instanceof Error&&issue.message?issue.message:'Calls could not be loaded.');}
  },[agentId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the first load fetches from the server
  useEffect(()=>{void load();},[load]);
  return <div className="agents-form"><div className="agents-calls-head"><p className="agents-hint">Recent calls this agent answered. Transcripts are deleted on the same schedule as recordings.</p><Button variant="info-soft" size="sm" onClick={()=>void load()}><RefreshCw aria-hidden="true"/>Refresh</Button></div>
    {error?<p role="alert" className="agents-inline-error">{error}</p>:!calls?<p className="agents-hint">Loading calls…</p>:!calls.length?<p className="agents-hint">No calls yet.</p>:
    <Accordion type="single" collapsible>{calls.map(item=><AccordionItem key={item.callSid} value={item.callSid}><AccordionTrigger><span className="agents-call"><strong>{item.contactName||item.from||'Unknown caller'}</strong><span>{new Date(item.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})} · {length(item.duration)}</span><span className="agents-call-tags"><Badge variant={item.status==='failed'?'destructive':'secondary'}>{labels[item.status]??item.status}</Badge>{item.outcome&&item.outcome in outcomeLabels&&<Badge variant="outline">{outcomeLabels[item.outcome as InsightOutcome]}</Badge>}</span></span></AccordionTrigger>
      <AccordionContent><div className="agents-form">{item.summary&&<div className="agents-preview"><strong>Summary</strong><p>{item.summary}</p>{item.actionItems.length>0&&<ul>{item.actionItems.map(action=><li key={action}>{action}</li>)}</ul>}</div>}
        {item.transcript.length?<AgentTranscript turns={item.transcript} onTeach={onTeach}/>:<p className="agents-hint">Nothing was said on this call.</p>}</div></AccordionContent></AccordionItem>)}</Accordion>}</div>;
}
