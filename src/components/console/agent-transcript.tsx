'use client';
import {useState} from 'react';
import {Check,PencilLine} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import './bookings-workspace.css';
import {lessonFieldLimits,type AgentLesson,type AgentTurn} from '@/lib/agent-values';

export type Teach=(lesson:Omit<AgentLesson,'id'>)=>Promise<void>;
// A conversation in which any agent reply can be corrected into a lesson.
export function AgentTranscript({turns,onTeach}:{turns:Pick<AgentTurn,'role'|'text'|'interrupted'>[];onTeach:Teach}){
  const [open,setOpen]=useState<number|null>(null),[taught,setTaught]=useState<Set<number>>(new Set());
  const [situation,setSituation]=useState(''),[answer,setAnswer]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState('');
  function start(index:number){
    const before=turns.slice(0,index).findLast(turn=>turn.role!=='action'),asked=before?.role==='caller'?before.text:'';
    setSituation(asked?`The caller says something like: "${asked.slice(0,300)}"`:'');setAnswer('');setError('');setOpen(index);
  }
  async function save(){
    setSaving(true);setError('');
    try{await onTeach({situation:situation.trim(),answer:answer.trim()});setTaught(items=>new Set(items).add(open!));setOpen(null);}
    catch(issue){setError(issue instanceof Error?issue.message:'The lesson could not be saved.');}finally{setSaving(false);}
  }
  return <><div className="agents-transcript">{turns.map((turn,index)=>turn.role==='action'?<p key={index} className="agents-note">{turn.text}</p>:<div key={index} className="agents-bubble" data-role={turn.role}><p>{turn.text}</p>
    {turn.role==='agent'&&index>0&&<span>{turn.interrupted&&'Interrupted'}{taught.has(index)?<em><Check size={13} aria-hidden="true"/>Lesson saved</em>:<Button variant="ghost" size="xs" onClick={()=>start(index)}><PencilLine aria-hidden="true"/>Correct</Button>}</span>}</div>)}</div>
    <Dialog open={open!==null} onOpenChange={value=>{if(!value&&!saving)setOpen(null);}}><DialogContent className="agents-dialog"><DialogHeader><DialogTitle>Correct this reply</DialogTitle><DialogDescription>This is saved to the draft as a lesson. Calls use it after you publish.</DialogDescription></DialogHeader>
      {open!==null&&<blockquote className="agents-quote">{turns[open]?.text}</blockquote>}
      <div className="agents-field"><Label htmlFor="lesson-when">When</Label><Textarea id="lesson-when" rows={3} maxLength={lessonFieldLimits.situation} value={situation} onChange={event=>setSituation(event.target.value)}/></div>
      <div className="agents-field"><Label htmlFor="lesson-answer">What it should do or say</Label><Textarea id="lesson-answer" rows={4} maxLength={lessonFieldLimits.answer} value={answer} onChange={event=>setAnswer(event.target.value)}/></div>
      {error&&<p role="alert" className="agents-inline-error">{error}</p>}
      <DialogFooter><Button variant="outline" disabled={saving} onClick={()=>setOpen(null)}>Cancel</Button><Button className="agents-primary" disabled={saving||!situation.trim()||!answer.trim()} onClick={()=>void save()}>{saving?'Saving…':'Save lesson'}</Button></DialogFooter></DialogContent></Dialog></>;
}
