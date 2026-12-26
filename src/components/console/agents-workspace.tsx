'use client';
import {useCallback,useEffect,useId,useState} from 'react';
import {Bot,CircleAlert,Globe,Plus,Save,Trash2,UploadCloud} from 'lucide-react';
import {Alert,AlertDescription,AlertTitle} from '@/components/ui/alert';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle,AlertDialogTrigger} from '@/components/ui/alert-dialog';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {AgentCalls} from '@/components/console/agent-calls';
import {LessonsEditor,PersonaEditor,ProductsEditor} from '@/components/console/agent-editors';
import {BookingEditor} from '@/components/console/booking-editor';
import {AgentPractice} from '@/components/console/agent-practice';
import {AgentWebsiteDialog,type WebsiteResult} from '@/components/console/agent-website';
import {AgentVersions} from '@/components/console/agent-versions';
import {WorkspaceSkeleton} from '@/components/console/workspace-skeleton';
import {Switch} from '@/components/ui/switch';
import {Label} from '@/components/ui/label';
import {allTemplates,templateGroups,type AgentTemplate} from '@/lib/agent-templates';
import {agentLimits,answerModes,type AgentConfig,type AgentLesson,type AgentRecord,type AnswerMode} from '@/lib/agent-values';
import './agents-workspace.css';

async function call<T>(url:string,method='GET',body?:unknown):Promise<T>{
  let response:Response;
  try{response=await fetch(url,{method,cache:'no-store',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});}
  catch{throw new Error('VeilCall could not be reached. Check your connection and try again.');}
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Something went wrong. Please try again.');
  return data as T;
}
const message=(issue:unknown)=>issue instanceof Error?issue.message:'Something went wrong. Please try again.';

export function AgentsWorkspace({available}:{available:boolean}){
  const [agents,setAgents]=useState<AgentRecord[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  // Unsaved edits are kept per agent, so switching between agents loses nothing.
  const [edits,setEdits]=useState<Record<string,AgentConfig>>({});
  const [loading,setLoading]=useState(available),[busy,setBusy]=useState(''),[error,setError]=useState(''),[creating,setCreating]=useState(false),[importing,setImporting]=useState(false);
  const load=useCallback(async()=>{
    try{const data=await call<{agents:AgentRecord[]}>('/api/agents');setAgents(data.agents);setSelected(current=>current??data.agents[0]?.id??null);setError('');}
    catch(issue){setError(message(issue));}finally{setLoading(false);}
  },[]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the first load fetches from the server
  useEffect(()=>{if(available)void load();},[available,load]);
  const unsaved=Object.keys(edits).length>0;
  useEffect(()=>{
    if(!unsaved)return;
    const warn=(event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[unsaved]);

  const agent=agents.find(item=>item.id===selected)??null;
  const config=agent?edits[agent.id]??agent.draft:null;
  const dirty=!!agent&&!!edits[agent.id];
  const replace=(next:AgentRecord)=>setAgents(items=>items.map(item=>item.id===next.id?next:item));
  const edit=(next:AgentConfig)=>{if(agent)setEdits(items=>({...items,[agent.id]:next}));};

  async function saveConfig(target:AgentRecord,next:AgentConfig):Promise<AgentRecord>{
    const data=await call<{agent:AgentRecord}>(`/api/agents/${target.id}`,'PUT',{config:next,revision:target.revision});
    replace(data.agent);
    // Keep anything typed while the save was on its way.
    setEdits(items=>{if(items[target.id]!==next)return items;const rest={...items};delete rest[target.id];return rest;});
    return data.agent;
  }
  async function run(name:string,action:()=>Promise<void>){
    setBusy(name);setError('');
    try{await action();}catch(issue){setError(message(issue));}finally{setBusy('');}
  }
  const saveIfNeeded=async()=>dirty&&config?saveConfig(agent!,config):agent!;
  const save=()=>run('save',async()=>{await saveIfNeeded();});
  const publish=()=>run('publish',async()=>{const saved=await saveIfNeeded();replace((await call<{agent:AgentRecord}>(`/api/agents/${saved.id}`,'POST',{action:'publish',revision:saved.revision})).agent);});
  const answer=(mode:AnswerMode)=>run('answer',async()=>{setAgents((await call<{agents:AgentRecord[]}>(`/api/agents/${agent!.id}`,'POST',{action:'answer',mode})).agents);});
  const offer=(demo:boolean)=>run('demo',async()=>{replace((await call<{agent:AgentRecord}>(`/api/agents/${agent!.id}`,'POST',{action:'demo',demo})).agent);});
  const create=(template:AgentConfig)=>run('create',async()=>{
    const {agent:made}=await call<{agent:AgentRecord}>('/api/agents','POST',{config:template});
    setAgents(items=>[...items,made]);setSelected(made.id);setCreating(false);
  });
  const remove=()=>run('delete',async()=>{
    const id=agent!.id;await call(`/api/agents/${id}`,'DELETE');
    const rest=agents.filter(item=>item.id!==id);setAgents(rest);setSelected(rest[0]?.id??null);
    setEdits(items=>{const next={...items};delete next[id];return next;});
  });
  async function teach(lesson:Omit<AgentLesson,'id'>){
    if(!agent||!config)return;
    if(config.lessons.length>=agentLimits.lessons)throw new Error(`An agent can have up to ${agentLimits.lessons} lessons. Merge or remove some first.`);
    await saveConfig(agent,{...config,lessons:[...config.lessons,{id:crypto.randomUUID(),...lesson}]});
  }

  if(!available)return <div className="contacts-page agents-page shell"><Title/><div className="history-empty"><h2>AI agents aren&apos;t available yet.</h2><p>They are being prepared for customer workspaces. Calls, follow-ups and call history work as usual.</p></div></div>;
  const mode=answerModes.find(item=>item.value===agent?.answerMode)??answerModes[0];
  return <div className="contacts-page agents-page shell">
    <Title action={agents.length>0&&<Button className="agents-primary" disabled={!!busy||agents.length>=agentLimits.agents} onClick={()=>setCreating(true)}><Plus aria-hidden="true"/>New agent</Button>}/>
    {error&&<Alert variant="destructive" className="agents-error"><CircleAlert aria-hidden="true"/><AlertTitle>That didn&apos;t work</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
    {loading?<WorkspaceSkeleton label="Loading agents"/>:!agents.length?<section className="agents-panel agents-start"><h2>Create your first agent</h2><p>Pick a starting point. You can then fill in the business from its website.</p><TemplatePicker busy={!!busy} onPick={create}/></section>:<div className="agents-layout">
      <aside className="agents-panel agents-list" aria-label="Agents"><ul>{agents.map(item=>{const draft=edits[item.id]??item.draft;return <li key={item.id}>
        <button type="button" data-active={item.id===selected} aria-current={item.id===selected||undefined} onClick={()=>setSelected(item.id)}>
          <span className="agents-avatar"><Bot size={18} aria-hidden="true"/></span><span className="agents-list-text"><strong>{draft.name||'Unnamed'}</strong><span>{draft.role||'No role yet'}</span></span>
          {item.answerMode!=='off'?<Badge variant="success">On calls</Badge>:item.demo&&<Badge variant="info">Demo</Badge>}
        </button></li>;})}</ul></aside>
      {agent&&config&&<section className="agents-panel agents-detail" aria-label={`${config.name} settings`}>
        <header className="agents-head">
          <div><h2>{config.name||'Unnamed'}</h2><p>{agent.publishedVersion===null?'Not published yet':agent.publishedCurrent&&!dirty?`Version ${agent.publishedVersion} is live`:`Version ${agent.publishedVersion} is live. You have changes that aren't published.`}</p></div>
          <div className="agents-actions">
            <Button variant="outline" disabled={!!busy} onClick={()=>setImporting(true)}><Globe aria-hidden="true"/>Fill from website</Button>
            <Button variant="outline" disabled={!!busy||!dirty} onClick={save}><Save aria-hidden="true"/>{busy==='save'?'Saving…':dirty?'Save draft':'Saved'}</Button>
            <Button className="agents-primary" disabled={!!busy||(agent.publishedCurrent&&!dirty)} onClick={publish}><UploadCloud aria-hidden="true"/>{busy==='publish'?'Publishing…':'Publish'}</Button>
          </div>
        </header>
        <div className="agents-answering"><div><strong id="answering-label">Phone calls</strong><p>{agent.publishedVersion===null?'Publish the agent first, then choose which calls it answers.':mode.detail}</p></div>
          <Select value={agent.answerMode} disabled={!!busy||agent.publishedVersion===null} onValueChange={value=>void answer(value as AnswerMode)}><SelectTrigger aria-labelledby="answering-label"><SelectValue/></SelectTrigger>
            <SelectContent>{answerModes.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div>
        <div className="agents-answering agents-offer"><div><Label htmlFor="agent-demo">Offer as a demo</Label><p id="agent-demo-detail">{agent.publishedVersion===null?'Publish the agent first.':'The agent answering your calls can let callers try this one on the same call. Callers hear that the business is made up.'}</p></div>
          <Switch id="agent-demo" aria-describedby="agent-demo-detail" checked={agent.demo} disabled={!!busy||(agent.publishedVersion===null&&!agent.demo)} onCheckedChange={value=>void offer(value)}/></div>
        <Tabs key={agent.id} defaultValue="persona" className="agents-tabs">
          <div className="agents-tab-scroll"><TabsList><TabsTrigger value="persona">Persona</TabsTrigger><TabsTrigger value="products">Products <span>{config.products.length}</span></TabsTrigger><TabsTrigger value="lessons">Lessons <span>{config.lessons.length}</span></TabsTrigger><TabsTrigger value="bookings">Bookings</TabsTrigger><TabsTrigger value="practice">Practice</TabsTrigger><TabsTrigger value="calls">Calls</TabsTrigger><TabsTrigger value="versions">Versions</TabsTrigger></TabsList></div>
          <TabsContent value="persona"><PersonaEditor config={config} onChange={edit}/>
            <div className="agents-danger"><AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="sm" disabled={!!busy}><Trash2 aria-hidden="true"/>Delete agent</Button></AlertDialogTrigger>
              <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete {config.name}?</AlertDialogTitle><AlertDialogDescription>Its persona, products, lessons and versions are deleted for good. Transcripts of calls it answered are kept until they expire.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Keep agent</AlertDialogCancel><AlertDialogAction onClick={()=>void remove()}>Delete agent</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></TabsContent>
          <TabsContent value="products"><ProductsEditor config={config} onChange={edit}/></TabsContent>
          <TabsContent value="lessons"><LessonsEditor config={config} onChange={edit}/></TabsContent>
          <TabsContent value="bookings"><BookingEditor settings={config.bookings} onChange={bookings=>edit({...config,bookings})}/></TabsContent>
          {/* Kept mounted so a practice conversation survives a visit to another tab. */}
          <TabsContent value="practice" forceMount className="data-[state=inactive]:hidden"><AgentPractice config={config} onTeach={teach} onSend={async turns=>{const saved=await saveIfNeeded();return call(`/api/agents/${saved.id}`,'POST',{action:'practice',turns});}}/></TabsContent>
          <TabsContent value="calls"><AgentCalls agent={agent} name={config.name||'This agent'} busy={!!busy} onTeach={teach} onPublish={()=>void publish()} onAnswer={mode=>void answer(mode)}/></TabsContent>
          <TabsContent value="versions"><AgentVersions key={agent.publishedVersion??0} agent={agent} name={config.name||'this agent'} busy={!!busy} onPublish={()=>void publish()} onRestore={edit}/></TabsContent>
        </Tabs>
      </section>}
    </div>}
    {importing&&agent&&config&&<AgentWebsiteDialog key={agent.id} config={config} onRead={from=>call<WebsiteResult>('/api/agents/website','POST',from)} onApply={edit} onClose={()=>setImporting(false)}/>}
    <Dialog open={creating} onOpenChange={setCreating}><DialogContent className="agents-dialog agents-new"><DialogHeader><DialogTitle>New agent</DialogTitle><DialogDescription>Pick a starting point. You can then fill in the business from its website.</DialogDescription></DialogHeader><TemplatePicker busy={!!busy} onPick={create}/></DialogContent></Dialog>
  </div>;
}
function TemplatePicker({busy,onPick}:{busy:boolean;onPick:(config:AgentConfig)=>void}){
  const [sample,setSample]=useState(false),id=useId();
  const pick=(item:AgentTemplate)=>{
    if(sample)return onPick(item.sample!);
    const {bookings}=item.config,timezone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    onPick(bookings.mode==='off'||!timezone?item.config:{...item.config,bookings:{...bookings,timezone}});
  };
  return <div className="agents-picker"><div className="agents-sample"><div><Label htmlFor={id}>Create a made-up demo business</Label><p>Comes with a name, prices and answers, ready to show callers what an agent can do.</p></div><Switch id={id} checked={sample} onCheckedChange={setSample}/></div>
    <div className="agents-picker-list">{templateGroups.map(group=>{const items=allTemplates.filter(item=>item.group===group&&(!sample||item.sample));return items.length>0&&<section key={group}><h3>{group}</h3><div className="agents-templates">{items.map(item=><button key={item.key} type="button" disabled={busy} onClick={()=>pick(item)}><strong>{item.label}</strong><span>{sample?item.sample!.business:item.detail}</span></button>)}</div></section>;})}</div></div>;
}
function Title({action}:{action?:React.ReactNode}){
  return <div className="history-title"><div><p className="dialer-eyebrow"><span className="dialer-blink"/> VEILCALL / AI AGENTS</p><h1>AI agents</h1><p>Give an agent a role and teach it your products. Practise with it, correct it, then let it answer your calls.</p></div>{action}</div>;
}
