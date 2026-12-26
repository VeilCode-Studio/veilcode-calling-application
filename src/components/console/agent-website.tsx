'use client';
import {useId,useState} from 'react';
import {Globe} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Textarea} from '@/components/ui/textarea';
import type {AgentConfig} from '@/lib/agent-values';
import {applySite,siteChoices,type SiteSuggestion} from '@/lib/site-values';

export interface WebsiteResult {site:SiteSuggestion;pages:string[]}
const groups=['Business','What it knows','Bookings'] as const;
export function AgentWebsiteDialog({config,onRead,onApply,onClose}:{config:AgentConfig;onRead:(from:{url:string}|{text:string})=>Promise<WebsiteResult>;onApply:(config:AgentConfig)=>void;onClose:()=>void}){
  const id=useId(),[url,setUrl]=useState(''),[text,setText]=useState(''),[pasting,setPasting]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [result,setResult]=useState<WebsiteResult|null>(null),[picked,setPicked]=useState<ReadonlySet<string>>(new Set());
  const choices=result?siteChoices(config,result.site):[];
  async function read(){
    setBusy(true);setError('');
    try{const found=await onRead(pasting?{text}:{url});setResult(found);setPicked(new Set(siteChoices(config,found.site).filter(item=>item.checked).map(item=>item.key)));}
    catch(issue){setError(issue instanceof Error?issue.message:'Something went wrong. Please try again.');}finally{setBusy(false);}
  }
  function apply(){
    const next=applySite(config,result!.site,picked);
    if('error' in next)setError(next.error);else{onApply(next.config);onClose();}
  }
  const toggle=(key:string,on:boolean)=>setPicked(current=>{const next=new Set(current);if(on)next.add(key);else next.delete(key);return next;});
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="agents-dialog agents-website"><DialogHeader><DialogTitle>{result?'Choose what to add':'Fill from a website'}</DialogTitle>
    <DialogDescription>{result?`${result.pages.length?`Read ${result.pages.length} ${result.pages.length===1?'page':'pages'} of ${new URL(result.pages[0]).hostname}. `:''}Anything you already wrote stays unless you tick a replacement.`:'VeilCall reads the business\'s public pages and suggests its details, products, services and opening hours. You choose what to keep.'}</DialogDescription></DialogHeader>
    {!result?<form className="agents-form" onSubmit={event=>{event.preventDefault();void read();}}>
      {pasting?<div className="agents-field"><Label htmlFor={`${id}-text`}>Text from the website</Label><Textarea id={`${id}-text`} rows={8} className="max-h-64" maxLength={30000} placeholder="Copy the text from the about, prices and contact pages, then paste it here." value={text} disabled={busy} onChange={event=>setText(event.target.value)}/></div>
      :<div className="agents-field"><Label htmlFor={`${id}-url`}>Website address</Label><Input id={`${id}-url`} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="example.com" maxLength={500} value={url} disabled={busy} onChange={event=>setUrl(event.target.value)}/></div>}
      <div><Button type="button" variant="link" size="sm" className="h-auto px-0" disabled={busy} onClick={()=>{setPasting(!pasting);setError('');}}>{pasting?'Use a website address':'Paste the text instead'}</Button></div>
      {busy&&<p role="status" className="agents-hint">{pasting?'Reading the text.':'Reading the website.'} This can take up to a minute.</p>}
      {error&&<p role="alert" className="agents-inline-error">{error}</p>}
      <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" className="agents-primary" disabled={busy||!(pasting?text:url).trim()}><Globe aria-hidden="true"/>{busy?'Reading…':pasting?'Read text':'Read website'}</Button></DialogFooter></form>
    :<><div className="agents-website-list">{!choices.length&&<p className="agents-hint">This agent already has everything that was found.</p>}
        {groups.map(group=>{const items=choices.filter(item=>item.group===group);return items.length>0&&<fieldset key={group}><legend>{group}</legend>{items.map(item=><div key={item.key}><Checkbox id={`${id}-${item.key}`} checked={picked.has(item.key)} aria-describedby={`${id}-${item.key}-detail`} onCheckedChange={value=>toggle(item.key,value===true)}/>
          <div><Label htmlFor={`${id}-${item.key}`}>{item.label}</Label><p id={`${id}-${item.key}-detail`}>{item.detail}</p></div></div>)}</fieldset>;})}</div>
      <p className="agents-hint">These go into your draft. Check prices and hours before you publish.{config.bookings.mode==='off'&&choices.some(item=>item.group==='Bookings')&&' Bookings stay off until you turn them on in the Bookings tab.'}</p>
      {error&&<p role="alert" className="agents-inline-error">{error}</p>}
      <DialogFooter><Button variant="outline" onClick={()=>{setResult(null);setError('');}}>Start again</Button><Button className="agents-primary" disabled={!picked.size} onClick={apply}>Add {picked.size} to draft</Button></DialogFooter></>}
  </DialogContent></Dialog>;
}
