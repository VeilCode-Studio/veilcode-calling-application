'use client';
import {useEffect,useRef,useState} from 'react';
import {Ban,CheckCircle2,RefreshCw,ShieldCheck} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {Card,CardContent} from '@/components/ui/card';
import {Skeleton} from '@/components/ui/skeleton';
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription,SheetFooter} from '@/components/ui/sheet';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel} from '@/components/ui/alert-dialog';
interface Entry {phone:string;reason:string;blockedAt:string}
export function DoNotCallManager({initialPhone,onClose,onSaved}:{initialPhone:string;onClose:()=>void;onSaved:()=>void}){
  const [phone,setPhone]=useState(initialPhone),[reason,setReason]=useState(''),[items,setItems]=useState<Entry[]>([]),[next,setNext]=useState<string|null>(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[revision,setRevision]=useState(0);
  const [confirm,setConfirm]=useState<{phone:string;blocked:boolean;reason:string}|null>(null),[restore,setRestore]=useState<Entry|null>(null);
  const origin=useRef<HTMLElement|null>(null);
  useEffect(()=>{origin.current=document.activeElement instanceof HTMLElement?document.activeElement:null;},[]);
  useEffect(()=>{
    const controller=new AbortController();
    void fetch('/api/contacts/do-not-call',{cache:'no-store',signal:controller.signal}).then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error||'The list could not be loaded.');if(!controller.signal.aborted){setItems(data.items);setNext(data.next);}}).catch(issue=>{if(!controller.signal.aborted)setError(issue.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[revision]);
  function reload(){setLoading(true);setError('');setRevision(value=>value+1);}
  async function save(){
    if(!confirm)return;setBusy(true);setError('');setMessage('');
    try{const response=await fetch('/api/contacts/do-not-call',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(confirm)}),data=await response.json();if(!response.ok)throw new Error(data.error||'The change could not be saved.');setMessage(confirm.blocked?'Number added to Do Not Call. Outgoing calls are blocked.':'Number removed from Do Not Call. Normal calling checks still apply.');setConfirm(null);setRestore(null);setPhone('');setReason('');reload();onSaved();}
    catch(issue){setError(issue instanceof Error?issue.message:'The change could not be saved.');setConfirm(null);}
    finally{setBusy(false);}
  }
  return <Sheet open onOpenChange={open=>{if(!open&&!busy)onClose();}}><SheetContent className="audio-settings-sheet" onCloseAutoFocus={event=>{event.preventDefault();origin.current?.focus();}} onInteractOutside={event=>{if(busy)event.preventDefault();}} onEscapeKeyDown={event=>{if(busy)event.preventDefault();}}>
    <SheetHeader><SheetTitle className="flex items-center gap-2"><ShieldCheck size={21}/>Do Not Call</SheetTitle><SheetDescription>Protect the people who asked you to stop calling. This list belongs to your account.</SheetDescription></SheetHeader>
    <div className="audio-settings-body space-y-5">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Blocks cover manual dialing, saved contacts and reimports. Incoming calls and calls already started are unaffected. Deleting a contact keeps its block.</div>
      {error&&<div role="alert" className="review-message">{error}<Button variant="outline" size="sm" disabled={busy} onClick={reload}><RefreshCw size={14}/>Retry list</Button></div>}
      {message&&<p role="status" className="flex items-start gap-2 text-sm text-emerald-800"><CheckCircle2 size={18}/>{message}</p>}
      <Card><CardContent className="space-y-4 pt-5"><h3 className="font-semibold">{restore?'Restore outgoing calling':'Block an outgoing number'}</h3><form className="space-y-4" onSubmit={event=>{event.preventDefault();if(!reason.trim()||!phone.trim())return;setError('');setConfirm({phone:restore?.phone??phone,blocked:!restore,reason:reason.trim()});}}>
        <div className="space-y-2"><Label htmlFor="dnc-phone">International phone number</Label><Input id="dnc-phone" type="tel" placeholder="+44 20 7946 0123" required maxLength={32} disabled={busy||!!restore} value={restore?.phone??phone} onChange={event=>setPhone(event.target.value)}/></div>
        <div className="space-y-2"><Label htmlFor="dnc-reason">{restore?'Why is it appropriate to call again?':'Why should calls stop?'}</Label><Textarea id="dnc-reason" required maxLength={300} value={reason} disabled={busy} onChange={event=>setReason(event.target.value)} placeholder={restore?'For example, the person explicitly asked you to call again.':'For example, the person asked not to receive calls.'}/></div>
        <div className="flex flex-wrap gap-2"><Button variant={restore?'info':'destructive'} disabled={busy||!reason.trim()||(!restore&&!phone.trim())}><Ban size={15}/>{restore?'Review restoration':'Review block'}</Button>{restore&&<Button type="button" variant="outline" onClick={()=>{setRestore(null);setReason('');}}>Cancel restoration</Button>}</div>
      </form></CardContent></Card>
      <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Blocked numbers</h3><Button variant="info-soft" size="sm" disabled={loading||busy} onClick={reload}><RefreshCw size={14}/>Refresh</Button></div>
      {loading?<Skeleton className="h-24 w-full"/>:items.length===0?<p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">No numbers on your Do Not Call list.</p>:<div className="space-y-3">{items.map(item=><Card key={item.phone}><CardContent className="space-y-3 pt-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{item.phone}</strong><Badge variant="destructive">Do Not Call</Badge></div><p className="break-words text-sm text-muted-foreground">{item.reason}</p><Button variant="outline" size="sm" disabled={busy} onClick={()=>{setRestore(item);setPhone(item.phone);setReason('');document.getElementById('dnc-reason')?.focus();}}>Review restoration</Button></CardContent></Card>)}</div>}
      {next&&<Button variant="outline" disabled={busy||loading} onClick={async()=>{setBusy(true);try{const response=await fetch(`/api/contacts/do-not-call?after=${encodeURIComponent(next)}`,{cache:'no-store'}),data=await response.json();if(!response.ok)throw new Error(data.error||'More numbers could not be loaded.');setItems(previous=>[...previous,...data.items.filter((item:Entry)=>!previous.some(old=>old.phone===item.phone))]);setNext(data.next);}catch(issue){setError(issue instanceof Error?issue.message:'More numbers could not be loaded.');}finally{setBusy(false);}}}>Load more numbers</Button>}
    </div><SheetFooter><Button variant="outline" disabled={busy} onClick={onClose}>Done</Button></SheetFooter>
    <AlertDialog open={!!confirm} onOpenChange={open=>{if(!open&&!busy)setConfirm(null);}}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirm?.blocked?'Stop outgoing calls to this number?':'Restore calling to this number?'}</AlertDialogTitle><AlertDialogDescription>{confirm?.phone}. {confirm?.blocked?'Future outgoing attempts will be refused. Calls already started continue.':'Only restore calling when you have an appropriate reason to contact this person again.'} The change and reason are saved in your account audit.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><Button variant={confirm?.blocked?'destructive':'info'} disabled={busy} onClick={()=>void save()}>{busy?'Saving...':confirm?.blocked?'Confirm block':'Confirm restoration'}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </SheetContent></Sheet>;
}
