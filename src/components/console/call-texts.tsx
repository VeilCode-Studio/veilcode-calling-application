"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, MessageSquareText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeatures } from "@/lib/use-features";
import { isFailedMessage, type Conversation } from "@/lib/message-values";

// Conversations are shared by every call detail; refetch at most every 20s.
let cache:{at:number;value:Promise<Conversation[]>}|null=null;
function conversations():Promise<Conversation[]>{
  if(!cache||Date.now()-cache.at>20000){
    const value=fetch("/api/messages",{cache:"no-store"}).then(async response=>{const data=await response.json();if(!response.ok)throw new Error();return data.conversations??[];});
    value.catch(()=>{cache=null;});
    cache={at:Date.now(),value};
  }
  return cache.value;
}

// Texting shortcut on a call: shows whether this number has been texted and
// opens the conversation (with its history) or a new message to it.
export function CallTexts({number,name}:{number:string;name:string|null}){
  const {messages}=useFeatures();
  const [state,setState]=useState<{peer:string;value:Conversation|null|"error"}|null>(null);
  useEffect(()=>{
    if(!messages)return;
    let active=true;
    conversations().then(list=>{if(active)setState({peer:number,value:list.find(item=>item.peer===number)??null});}).catch(()=>{if(active)setState({peer:number,value:"error"});});
    return ()=>{active=false;};
  },[messages,number]);
  if(!messages)return null;
  const conversation=state?.peer===number?state.value:undefined;
  const href=`/console/messages?to=${encodeURIComponent(number)}${name?`&name=${encodeURIComponent(name.slice(0,80))}`:""}`;
  const who=name||number;
  return <div className="call-texts" aria-live="polite">
    <span className="call-texts-icon"><MessageSquareText size={18} aria-hidden="true"/></span>
    <div className="call-texts-copy">
      <strong>Text messages</strong>
      {conversation===undefined?<Skeleton className="h-3 w-48"/>
        :conversation==="error"?<p>Text history could not be checked. You can still open a conversation.</p>
        :conversation?<p>{isFailedMessage({direction:conversation.lastDirection,status:conversation.lastStatus})&&<span className="call-texts-failed"><AlertCircle size={12} aria-hidden="true"/>Last text not delivered</span>}{isFailedMessage({direction:conversation.lastDirection,status:conversation.lastStatus})&&" · "}
            {conversation.lastDirection==="outbound"?"You: ":`${who.split(" ")[0]}: `}<q>{conversation.lastBody}</q>
            <time dateTime={conversation.lastAt}> · {new Date(conversation.lastAt).toLocaleDateString(undefined,{day:"numeric",month:"short"})}</time></p>
        :<p>You haven&apos;t texted {who} yet.</p>}
    </div>
    {conversation&&conversation!=="error"&&conversation.unread>0&&<Badge variant="success">{conversation.unread} new</Badge>}
    <Button asChild size="sm" variant="info-soft"><Link href={href}>{conversation&&conversation!=="error"?<><MessageSquareText size={14}/>View texts</>:<><Send size={14}/>Send a text</>}</Link></Button>
  </div>;
}
