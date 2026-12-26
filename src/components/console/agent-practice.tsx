'use client';
import {useEffect,useRef,useState} from 'react';
import {RotateCcw,Send} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {AgentTranscript,type Teach} from '@/components/console/agent-transcript';
import {agentGreeting,type AgentConfig,type AgentTurn} from '@/lib/agent-values';

type Turn=Pick<AgentTurn,'role'|'text'|'result'>;
type Reply={turns:Turn[];action:'transfer_to_person'|'end_call'|null};
export function AgentPractice({config,onSend,onTeach}:{config:AgentConfig;onSend:(turns:Turn[])=>Promise<Reply>;onTeach:Teach}){
  // The conversation without its greeting, which always reflects the current draft.
  const [turns,setTurns]=useState<Turn[]>([]),[round,setRound]=useState(0);
  const [text,setText]=useState(''),[sending,setSending]=useState(false),[error,setError]=useState(''),[ending,setEnding]=useState<Reply['action']>(null);
  const scroll=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  const conversation:Turn[]=[{role:'agent',text:agentGreeting(config)},...turns];
  useEffect(()=>{scroll.current?.scrollTo({top:scroll.current.scrollHeight});},[turns.length,sending]);
  async function send(){
    const said=text.trim();if(!said||sending)return;
    const next:Turn[]=[...conversation,{role:'caller',text:said}];
    setTurns(next.slice(1));setText('');setSending(true);setError('');
    try{const reply=await onSend(next);setTurns([...next.slice(1),...reply.turns]);setEnding(reply.action);}
    catch(issue){setTurns(turns);setText(said);setError(issue instanceof Error?issue.message:'The agent could not reply.');}
    finally{setSending(false);}
  }
  function restart(){setTurns([]);setEnding(null);setError('');setText('');setRound(value=>value+1);input.current?.focus();}
  return <div className="agents-practice"><p className="agents-hint">You play the caller. This uses your current draft and the same AI as a real call. Free times are real, but nothing is booked.</p>
    <div className="agents-chat" ref={scroll} aria-live="polite"><AgentTranscript key={round} turns={conversation} onTeach={onTeach}/>{sending&&<p className="agents-hint">{config.name} is thinking…</p>}
      {ending&&<p className="agents-hint agents-ending">{ending==='transfer_to_person'?'On a real call, your browser would ring now.':'On a real call, the agent would hang up now.'}</p>}</div>
    {error&&<p role="alert" className="agents-inline-error">{error}</p>}
    <form onSubmit={event=>{event.preventDefault();void send();}}><Input ref={input} aria-label="What the caller says" value={text} maxLength={1000} disabled={!!ending||conversation.length>=100} placeholder={ending?'Start again to keep practising':'Say something as the caller…'} onChange={event=>setText(event.target.value)}/>
      <Button type="submit" className="agents-primary" disabled={sending||!text.trim()||!!ending}><Send aria-hidden="true"/>Send</Button><Button type="button" variant="outline" disabled={sending||!turns.length} onClick={restart}><RotateCcw aria-hidden="true"/>Start again</Button></form></div>;
}
