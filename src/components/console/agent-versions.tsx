'use client';
import {useEffect,useState} from 'react';
import {History} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import type {AgentConfig,AgentRecord,AgentVersion} from '@/lib/agent-values';
export function AgentVersions({agent,onRestore}:{agent:AgentRecord;onRestore:(config:AgentConfig)=>void}){
  const [versions,setVersions]=useState<AgentVersion[]|null>(null),[error,setError]=useState(''),[restored,setRestored]=useState<number|null>(null);
  useEffect(()=>{
    let active=true;
    fetch(`/api/agents/${agent.id}`,{cache:'no-store'}).then(async response=>{const data=await response.json();if(!response.ok)throw new Error();if(active)setVersions(data.versions);}).catch(()=>{if(active)setError('Versions could not be loaded. Refresh to try again.');});
    return()=>{active=false;};
  },[agent.id]);
  return <div className="agents-form"><p className="agents-hint">Each time you publish, a version is saved. Restoring one replaces your draft. Calls change only when you publish again.</p>
    {error?<p role="alert" className="agents-inline-error">{error}</p>:!versions?<p className="agents-hint">Loading versions…</p>:!versions.length?<p className="agents-hint">Nothing published yet.</p>:
    <ul className="agents-versions">{versions.map(item=><li key={item.version}><div><strong>Version {item.version}</strong>{item.version===agent.publishedVersion&&<Badge variant="success">Live</Badge>}<span>{new Date(item.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})} · {item.config.products.length} products, {item.config.lessons.length} lessons</span></div>
      <Button variant="outline" size="sm" onClick={()=>{onRestore(item.config);setRestored(item.version);}}><History aria-hidden="true"/>{restored===item.version?'Restored to draft':'Restore to draft'}</Button></li>)}</ul>}</div>;
}
