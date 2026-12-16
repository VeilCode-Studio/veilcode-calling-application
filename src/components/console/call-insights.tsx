"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ListChecks, PhoneForwarded, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { outcomeLabels, type CallInsight, type InsightOutcome } from "@/lib/insight-values";
import "./call-insights.css";

const outcomeTone:Record<InsightOutcome,"success"|"warning"|"neutral"|"info"|"destructive">={
  interested:"success",resolved:"success",callback_requested:"info",voicemail:"neutral",no_conversation:"neutral",not_interested:"destructive",other:"neutral",
};

export function CallInsights({recordingSid}:{recordingSid:string}){
  const [enabled,setEnabled]=useState(false);
  const [insight,setInsight]=useState<CallInsight|null>(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const mounted=useRef(true);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch(`/api/voice/recordings/${recordingSid}/insights`,{cache:"no-store",signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Insights are unavailable.");
    if(mounted.current&&!signal?.aborted){setEnabled(data.enabled===true);setInsight(data.insight??null);}
    return data.insight as CallInsight|null;
  },[recordingSid]);
  useEffect(()=>{
    mounted.current=true;const controller=new AbortController();
    load(controller.signal).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>{mounted.current=false;controller.abort();};
  },[load]);
  // Poll while the provider works; stop on a final state.
  useEffect(()=>{
    if(insight?.status!=="processing")return;
    const timer=window.setInterval(()=>{void load().catch(()=>{});},4000);
    return ()=>window.clearInterval(timer);
  },[insight?.status,load]);
  async function generate(force=false){
    setBusy(true);setMessage("");
    try{
      const response=await fetch(`/api/voice/recordings/${recordingSid}/insights`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({force})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Insights could not be started.");
      if(mounted.current)setInsight(data.insight??null);
    }catch(error){if(mounted.current)setMessage(error instanceof Error?error.message:"Insights could not be started.");}
    finally{if(mounted.current)setBusy(false);}
  }
  if(loading||!enabled)return null;
  return <section className="call-insights" aria-label="AI call summary">
    <div className="call-insights-heading"><span className="call-insights-icon"><Sparkles size={16}/></span><h4>AI summary</h4>
      {insight?.status==="ready"&&insight.outcome&&<Badge variant={outcomeTone[insight.outcome]}>{outcomeLabels[insight.outcome]}</Badge>}</div>
    {!insight&&<div className="call-insights-empty"><p>Get a transcript, a short summary and next steps for this recording. The audio is sent to OpenAI for processing.</p>
      <Button type="button" size="sm" className="call-insights-generate" disabled={busy} onClick={()=>void generate()}><Sparkles size={14}/>{busy?"Starting…":"Transcribe & summarise"}</Button></div>}
    {insight?.status==="processing"&&<div className="grid gap-2" role="status" aria-label="Generating summary"><Skeleton className="h-4 w-11/12"/><Skeleton className="h-4 w-9/12"/><Skeleton className="h-4 w-6/12"/><p className="call-insights-note">Transcribing and summarising. This usually takes under a minute.</p></div>}
    {insight?.status==="failed"&&<div className="call-insights-empty"><p role="alert">{insight.error||"Insights could not be generated."}</p>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>void generate()}><RefreshCw size={14}/>Try again</Button></div>}
    {insight?.status==="ready"&&<>
      <p className="call-insights-summary">{insight.summary}</p>
      {insight.callbackRequested&&<p className="call-insights-flag"><PhoneForwarded size={14}/>A callback was requested. Set one in Outcome &amp; follow-up.</p>}
      {insight.actionItems.length>0&&<div className="call-insights-actions"><h5><ListChecks size={14}/>Next steps</h5><ul>{insight.actionItems.map((item,index)=><li key={index}><CheckCircle2 size={14}/>{item}</li>)}</ul></div>}
      <Accordion type="single" collapsible><AccordionItem value="transcript"><AccordionTrigger>Full transcript</AccordionTrigger><AccordionContent><p className="call-insights-transcript">{insight.transcript||"No speech was detected."}</p></AccordionContent></AccordionItem></Accordion>
      <div className="call-insights-footer"><span>AI-generated. Check important details against the recording.</span><Button type="button" variant="ghost" size="xs" disabled={busy} onClick={()=>void generate(true)}>Regenerate</Button></div>
    </>}
    {message&&<p className="call-insights-note" role="alert">{message}</p>}
  </section>;
}
