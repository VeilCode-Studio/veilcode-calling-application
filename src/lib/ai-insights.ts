import "server-only";
import { claimInsight, completeInsight, failInsight, recordingOwner } from "@/lib/insight-store";
import { maxInsightSeconds, maxTranscriptCharacters, parseInsightContent, summaryPrompt } from "@/lib/insight-values";
import { aiInsightsEnabled, premiumFeatureAccess } from "@/lib/premium-features";
import { emitAutomationEvent } from "@/lib/automation-webhooks";

export class InsightError extends Error {
  constructor(message:string,public readonly status=400){super(message);}
}
const openAiBase="https://api.openai.com/v1";
const transcribeModel=()=>process.env.OPENAI_TRANSCRIBE_MODEL?.trim()||"gpt-4o-mini-transcribe";
const summaryModel=()=>process.env.OPENAI_SUMMARY_MODEL?.trim()||"gpt-4o-mini";

async function recordingAudio(recordingSid:string):Promise<Blob>{
  const account=process.env.TWILIO_ACCOUNT_SID,key=process.env.TWILIO_API_KEY_SID,secret=process.env.TWILIO_API_KEY_SECRET;
  if(!account||!/^AC[0-9a-f]{32}$/i.test(account)||!key||!secret)throw new InsightError("Recording audio is unavailable.",503);
  // Mono mixes both sides of the conversation into one track for transcription.
  const response=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Recordings/${recordingSid}.mp3?RequestedChannels=1`,{
    headers:{Authorization:`Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`},cache:"no-store",signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw new InsightError("Recording audio could not be loaded from Twilio.",503);
  const audio=await response.blob();
  if(audio.size>24*1024*1024)throw new InsightError("This recording is too large to transcribe.",413);
  return audio;
}

async function openAi(path:string,init:RequestInit):Promise<unknown>{
  const response=await fetch(`${openAiBase}${path}`,{...init,headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY?.trim()}`,...init.headers},cache:"no-store",signal:AbortSignal.timeout(90000)});
  if(!response.ok){
    // Never surface provider bodies: they can echo request content.
    throw new InsightError(response.status===429?"The AI provider is busy or out of quota. Try again later.":"The AI provider could not process this recording.",502);
  }
  return response.json();
}

async function transcribe(audio:Blob):Promise<string>{
  const form=new FormData();
  form.append("file",audio,"recording.mp3");form.append("model",transcribeModel());form.append("response_format","json");
  const result=await openAi("/audio/transcriptions",{method:"POST",body:form}) as {text?:unknown};
  return typeof result.text==="string"?result.text.trim().slice(0,maxTranscriptCharacters):"";
}

export async function summariseConversation(transcript:string){return summarise(transcript,"conversation");}
async function summarise(transcript:string,kind:"conversation"|"voicemail"){
  const result=await openAi("/chat/completions",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:summaryModel(),temperature:0.2,response_format:{type:"json_object"},messages:summaryPrompt(transcript,kind)})}) as {choices?:{message?:{content?:unknown}}[]};
  const content=result.choices?.[0]?.message?.content;
  let parsed:unknown=null;
  try{parsed=typeof content==="string"?JSON.parse(content):null;}catch{parsed=null;}
  const insight=parseInsightContent(parsed);
  if(!insight)throw new InsightError("The AI summary was incomplete. Try again.",502);
  return insight;
}

// Runs one transcription and summary. Call only after claimInsight succeeded.
async function processClaimed(recordingSid:string,owner:{operatorId:string;callSid:string;kind:"conversation"|"voicemail"}){
  const kind=owner.kind;
  try{
    const transcript=await transcribe(await recordingAudio(recordingSid));
    const content=transcript.length<8
      ?{summary:"No speech was detected in this recording.",outcome:"no_conversation" as const,actionItems:[],callbackRequested:false}
      :await summarise(transcript,kind);
    await completeInsight(recordingSid,transcript,content,`${transcribeModel()} + ${summaryModel()}`);
    await emitAutomationEvent("insight.ready",owner.operatorId,{callSid:owner.callSid,recordingSid,kind,...content});
  }catch(error){
    await failInsight(recordingSid,error instanceof InsightError?error.message:"Insights could not be generated. Try again.").catch(()=>{});
  }
}

export async function requestInsight(recordingSid:string,operatorId:string,force=false):Promise<()=>Promise<void>>{
  if(!aiInsightsEnabled())throw new InsightError("AI insights are not enabled.",503);
  if(!premiumFeatureAccess(operatorId))throw new InsightError("AI insights are not available on your plan yet.",403);
  const owner=await recordingOwner(recordingSid);
  if(!owner||owner.operatorId!==operatorId)throw new InsightError("Recording not found.",404);
  if(owner.duration>maxInsightSeconds)throw new InsightError("Recordings longer than 60 minutes cannot be summarised.",413);
  if(!await claimInsight(recordingSid,force))throw new InsightError("Insights are already ready or in progress for this recording.",409);
  return ()=>processClaimed(recordingSid,owner);
}

// Automatic run after a completed recording; silently skips anything not eligible.
export async function automaticInsight(recordingSid:string){
  const owner=await recordingOwner(recordingSid);
  if(!owner||!premiumFeatureAccess(owner.operatorId)||owner.duration<3||owner.duration>maxInsightSeconds)return;
  if(await claimInsight(recordingSid))await processClaimed(recordingSid,owner);
}
