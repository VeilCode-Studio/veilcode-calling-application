'use client';
import {useId} from 'react';
import {Plus,Trash2} from 'lucide-react';
import {Accordion,AccordionContent,AccordionItem,AccordionTrigger} from '@/components/ui/accordion';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Textarea} from '@/components/ui/textarea';
import {agentFieldLimits,agentGreeting,agentLimits,agentVoices,lessonFieldLimits,productFieldLimits,type AgentConfig,type AgentProduct,type AgentVoice} from '@/lib/agent-values';

type EditorProps={config:AgentConfig;onChange:(config:AgentConfig)=>void};
function Field({label,hint,value,limit,rows,placeholder,onChange}:{label:string;hint?:string;value:string;limit:number;rows?:number;placeholder?:string;onChange:(value:string)=>void}){
  const id=useId(),props={id,value,maxLength:limit,placeholder,'aria-describedby':hint?`${id}-hint`:undefined};
  return <div className="agents-field"><Label htmlFor={id}>{label}</Label>
    {rows?<Textarea {...props} rows={rows} onChange={event=>onChange(event.target.value)}/>:<Input {...props} onChange={event=>onChange(event.target.value)}/>}
    {hint&&<p id={`${id}-hint`}>{hint}</p>}</div>;
}
export function PersonaEditor({config,onChange}:EditorProps){
  const id=useId(),set=(patch:Partial<AgentConfig>)=>onChange({...config,...patch});
  return <div className="agents-form">
    <div className="agents-row"><Field label="Name" value={config.name} limit={agentFieldLimits.name} onChange={name=>set({name})}/><Field label="Business name" value={config.business} limit={agentFieldLimits.business} placeholder="The name callers know" onChange={business=>set({business})}/></div>
    <div className="agents-row"><Field label="Role" value={config.role} limit={agentFieldLimits.role} placeholder="Salesperson" onChange={role=>set({role})}/>
      <div className="agents-field"><Label id={`${id}-voice`}>Voice</Label><Select value={config.voice} onValueChange={voice=>set({voice:voice as AgentVoice})}><SelectTrigger aria-labelledby={`${id}-voice`}><SelectValue/></SelectTrigger><SelectContent>{Object.entries(agentVoices).map(([key,item])=><SelectItem key={key} value={key}>{item.label}</SelectItem>)}</SelectContent></Select></div></div>
    <Field label="Goal of each call" rows={3} value={config.goal} limit={agentFieldLimits.goal} onChange={goal=>set({goal})}/>
    <Field label="Tone" rows={2} value={config.tone} limit={agentFieldLimits.tone} onChange={tone=>set({tone})}/>
    <Field label="Opening line" value={config.greeting} limit={agentFieldLimits.greeting} placeholder="How can I help you today?" onChange={greeting=>set({greeting})}/>
    <div className="agents-preview"><strong>What callers hear first</strong><p>{agentGreeting(config)}</p><span>The AI and transcription notice is always included.</span></div>
    <Field label="Rules" rows={5} hint="One per line. Include anything the agent must never say or promise." value={config.rules} limit={agentFieldLimits.rules} onChange={rules=>set({rules})}/>
  </div>;
}
export function ProductsEditor({config,onChange}:EditorProps){
  const update=(id:string,patch:Partial<AgentProduct>)=>onChange({...config,products:config.products.map(item=>item.id===id?{...item,...patch}:item)});
  const add=()=>onChange({...config,products:[...config.products,{id:crypto.randomUUID(),name:'New product',summary:'',price:'',benefits:'',faqs:'',objections:''}]});
  return <div className="agents-form"><p className="agents-hint">The agent only states facts and prices written here. Anything else, it offers to pass to you.</p>
    {config.products.length>0&&<Accordion type="single" collapsible defaultValue={config.products.length===1?config.products[0].id:undefined}>{config.products.map(product=><AccordionItem key={product.id} value={product.id}><AccordionTrigger>{product.name||'Unnamed product'}</AccordionTrigger><AccordionContent><div className="agents-form">
      <div className="agents-row"><Field label="Product name" value={product.name} limit={productFieldLimits.name} onChange={name=>update(product.id,{name})}/><Field label="Price" value={product.price} limit={productFieldLimits.price} placeholder="Leave blank to keep prices off calls" onChange={price=>update(product.id,{price})}/></div>
      <Field label="What it is" rows={3} value={product.summary} limit={productFieldLimits.summary} onChange={summary=>update(product.id,{summary})}/>
      <Field label="Benefits" rows={3} value={product.benefits} limit={productFieldLimits.benefits} onChange={benefits=>update(product.id,{benefits})}/>
      <Field label="Common questions and answers" rows={5} value={product.faqs} limit={productFieldLimits.faqs} onChange={faqs=>update(product.id,{faqs})}/>
      <Field label="Objections and how to answer them" rows={4} placeholder="Too expensive: explain that…" value={product.objections} limit={productFieldLimits.objections} onChange={objections=>update(product.id,{objections})}/>
      <div><Button variant="ghost" size="sm" onClick={()=>onChange({...config,products:config.products.filter(item=>item.id!==product.id)})}><Trash2 aria-hidden="true"/>Remove product</Button></div>
    </div></AccordionContent></AccordionItem>)}</Accordion>}
    <div><Button variant="outline" disabled={config.products.length>=agentLimits.products} onClick={add}><Plus aria-hidden="true"/>Add product</Button></div></div>;
}
export function LessonsEditor({config,onChange}:EditorProps){
  const set=(id:string,patch:{situation?:string;answer?:string})=>onChange({...config,lessons:config.lessons.map(item=>item.id===id?{...item,...patch}:item)});
  return <div className="agents-form"><p className="agents-hint">Lessons are corrections the agent follows from then on. Add them here, or press Correct on any reply in Practice or Calls.</p>
    {config.lessons.map((lesson,index)=><div key={lesson.id} className="agents-lesson"><Field label={`Lesson ${index+1}: when`} rows={2} value={lesson.situation} limit={lessonFieldLimits.situation} onChange={situation=>set(lesson.id,{situation})}/><Field label="Do or say" rows={2} value={lesson.answer} limit={lessonFieldLimits.answer} onChange={answer=>set(lesson.id,{answer})}/>
      <Button variant="ghost" size="icon" aria-label={`Remove lesson ${index+1}`} onClick={()=>onChange({...config,lessons:config.lessons.filter(item=>item.id!==lesson.id)})}><Trash2 aria-hidden="true"/></Button></div>)}
    <div><Button variant="outline" disabled={config.lessons.length>=agentLimits.lessons} onClick={()=>onChange({...config,lessons:[...config.lessons,{id:crypto.randomUUID(),situation:'',answer:''}]})}><Plus aria-hidden="true"/>Add lesson</Button></div></div>;
}
