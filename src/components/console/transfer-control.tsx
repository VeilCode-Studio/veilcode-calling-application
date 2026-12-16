"use client";
import { useState } from "react";
import { PhoneForwarded } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFeatures } from "@/lib/use-features";

export function TransferControl({callSid,defaultPrefix="+",className}:{callSid:string;defaultPrefix?:string;className?:string}){
  const features=useFeatures();
  const [open,setOpen]=useState(false),[to,setTo]=useState(defaultPrefix),[busy,setBusy]=useState(false),[error,setError]=useState("");
  if(!features.transfer)return null;
  async function transfer(){
    setBusy(true);setError("");
    try{
      const response=await fetch(`/api/voice/calls/${callSid}/transfer`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({to:to.replace(/[\s()-]/g,"")})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"The transfer could not be started.");
      setOpen(false);
    }catch(issue){setError(issue instanceof Error?issue.message:"The transfer could not be started.");}
    finally{setBusy(false);}
  }
  return <>
    <Button variant={className?"outline":"ghost"} type="button" className={className??"terminal-mute"} onClick={()=>{setError("");setOpen(true);}}><PhoneForwarded size={19}/> Transfer</Button>
    <Dialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}><DialogContent>
      <DialogHeader><DialogTitle>Transfer this call</DialogTitle><DialogDescription>The other person hears a short hold message and is connected to the number below. Your side of the call then ends.</DialogDescription></DialogHeader>
      <Label className="grid gap-2" htmlFor={`transfer-${callSid}`}>Transfer to<Input id={`transfer-${callSid}`} type="tel" inputMode="tel" autoComplete="off" value={to} maxLength={30} disabled={busy} placeholder="+447700900123" onChange={event=>setTo(event.target.value)}/></Label>
      <p className="text-sm text-muted-foreground">Use international format. Do Not Call numbers are blocked, and the transferred call shows your business number.</p>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter><Button variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</Button><Button disabled={busy||to.replace(/\D/g,"").length<7} onClick={()=>void transfer()}><PhoneForwarded size={16}/>{busy?"Transferring…":"Transfer call"}</Button></DialogFooter>
    </DialogContent></Dialog>
  </>;
}
