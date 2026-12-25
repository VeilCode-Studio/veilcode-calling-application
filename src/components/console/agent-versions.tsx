'use client';
import {useEffect,useState} from 'react';
import {GitCommitVertical,History,UploadCloud} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {AgentEmpty,AgentRowsLoading} from '@/components/console/agent-empty';
import type {AgentConfig,AgentRecord,AgentVersion} from '@/lib/agent-values';
const count=(total:number,word:string)=>`${total} ${word}${total===1?'':'s'}`;
export function AgentVersions({agent,name,busy,onPublish,onRestore}:{agent:AgentRecord;name:string;busy:boolean;onPublish:()=>void;onRestore:(config:AgentConfig)=>void}){
  const [versions,setVersions]=useState<AgentVersion[]|null>(null),[error,setError]=useState(''),[restored,setRestored]=useState<number|null>(null);
  useEffect(()=>{
    let active=true;
    fetch(`/api/agents/${agent.id}`,{cache:'no-store'}).then(async response=>{const data=await response.json();if(!response.ok)throw new Error();if(active)setVersions(data.versions);}).catch(()=>{if(active)setError('Versions could not be loaded. Refresh to try again.');});
    return()=>{active=false;};
  },[agent.id]);
  return <div className="agents-form"><div className="agents-section-head"><div><h3>Versions</h3><p>Every publish saves a version. Restoring one replaces your draft, and calls only change when you publish again.</p></div></div>
    {error?<p role="alert" className="agents-inline-error">{error}</p>:!versions?<AgentRowsLoading label="Loading versions"/>:!versions.length?<AgentEmpty icon={History} title="No versions yet" action={<Button className="agents-primary" disabled={busy} onClick={onPublish}><UploadCloud aria-hidden="true"/>Publish version 1</Button>}>Publishing saves {name} as version 1. You can keep editing safely and go back to it whenever you need to.</AgentEmpty>:
    <ul className="agents-rows agents-versions">{versions.map(item=><li key={item.version} className="agents-row-card" data-live={item.version===agent.publishedVersion||undefined}><span className="agents-avatar"><GitCommitVertical size={18} aria-hidden="true"/></span><div><strong>Version {item.version}</strong>{item.version===agent.publishedVersion&&<Badge variant="success">Live</Badge>}<span>{new Date(item.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})} · {count(item.config.products.length,'product')}, {count(item.config.lessons.length,'lesson')}</span></div>
      <Button variant="outline" size="sm" onClick={()=>{onRestore(item.config);setRestored(item.version);}}><History aria-hidden="true"/>{restored===item.version?'Restored to draft':'Restore to draft'}</Button></li>)}</ul>}</div>;
}
