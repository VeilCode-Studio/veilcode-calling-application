"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquarePlus, MessageSquareText, Phone, RefreshCw, Send } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WorkspaceSkeleton } from "@/components/console/workspace-skeleton";
import { maxMessageLength, messageSegments, type Conversation, type TextMessage } from "@/lib/message-values";
import type { CallerIdOption } from "@/lib/caller-id-types";
import "./messages-workspace.css";

const time=(value:string)=>new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
const statusLabel=(message:TextMessage)=>message.direction==="inbound"?"":message.status==="delivered"?"Delivered":["failed","undelivered"].includes(message.status)?"Not delivered":message.status==="sent"?"Sent":"Sending";

export function MessagesWorkspace({available,initialPeer}:{available:boolean;initialPeer:string|null}){
  const [senders,setSenders]=useState<CallerIdOption[]>([]);
  const [conversations,setConversations]=useState<Conversation[]>([]);
  const [messages,setMessages]=useState<TextMessage[]>([]);
  const [peer,setPeer]=useState<string|null>(initialPeer),[draftPeer,setDraftPeer]=useState(initialPeer??"+");
  const [composing,setComposing]=useState(!initialPeer);
  const [from,setFrom]=useState(""),[body,setBody]=useState("");
  const [loading,setLoading]=useState(available),[sending,setSending]=useState(false),[error,setError]=useState("");
  const thread=useRef<HTMLDivElement>(null);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch(`/api/messages${peer?`?peer=${encodeURIComponent(peer)}`:""}`,{cache:"no-store",signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Messages are unavailable.");
    if(signal?.aborted)return;
    setError("");setSenders(data.senders??[]);setConversations(data.conversations??[]);setMessages(peer?data.messages??[]:[]);
    setFrom(current=>current||data.senders?.[0]?.number||"");
  },[peer]);
  useEffect(()=>{
    if(!available)return;
    const controller=new AbortController();
    async function refresh(initial:boolean){
      try{await load(controller.signal);}
      catch(issue){if(initial&&!controller.signal.aborted)setError(issue instanceof Error?issue.message:"Messages are unavailable.");}
      finally{if(initial&&!controller.signal.aborted)setLoading(false);}
    }
    void refresh(true);
    const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void refresh(false);},10000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[available,load]);
  useEffect(()=>{thread.current?.scrollTo({top:thread.current.scrollHeight});},[messages.length,peer]);
  function open(number:string){setPeer(number);setComposing(false);setError("");setBody("");}
  async function send(){
    const to=(composing?draftPeer:peer??"").replace(/[\s()-]/g,"");
    setSending(true);setError("");
    try{
      const response=await fetch("/api/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({to,from,body})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"The message could not be sent.");
      setBody("");
      if(data.to!==peer){setPeer(data.to);setComposing(false);}
      else await load();
    }catch(issue){setError(issue instanceof Error?issue.message:"The message could not be sent.");}
    finally{setSending(false);}
  }
  const active=conversations.find(item=>item.peer===peer);
  const segments=messageSegments(body.trim());
  if(!available)return <div className="contacts-page messages-page shell"><MessagesTitle/><div className="history-empty"><h2>Text messaging isn&apos;t available yet.</h2><p>Texting is being prepared for customer workspaces. Calls, follow-ups and call history work as usual.</p></div></div>;
  return <div className="contacts-page messages-page shell">
    <MessagesTitle action={<Button variant="info-soft" disabled={loading} onClick={()=>{setLoading(true);void load().finally(()=>setLoading(false));}}><RefreshCw aria-hidden="true"/>Refresh</Button>}/>
    {error&&<div className="review-message" role="alert">{error}</div>}
    {loading&&!conversations.length&&!messages.length?<WorkspaceSkeleton label="Loading messages"/>:
    <div className="messages-layout">
      <aside className="messages-list" aria-label="Conversations">
        <Button className="messages-new" onClick={()=>{setComposing(true);setPeer(null);setDraftPeer("+");setBody("");}}><MessageSquarePlus size={17}/>New message</Button>
        {conversations.length===0&&<p className="messages-hint">No conversations yet. Start one with New message.</p>}
        <ul>{conversations.map(item=><li key={item.peer}><button type="button" className="messages-conversation" data-active={item.peer===peer} onClick={()=>open(item.peer)}>
          <span className="messages-avatar">{item.contactName?item.contactName.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join(""):<MessageSquareText size={17}/>}</span>
          <span className="messages-conversation-text"><strong>{item.contactName||item.peer}</strong><span>{item.lastDirection==="outbound"?"You: ":""}{item.lastBody}</span></span>
          <span className="messages-conversation-meta"><time dateTime={item.lastAt}>{new Date(item.lastAt).toLocaleDateString(undefined,{day:"numeric",month:"short"})}</time>{item.unread>0&&<Badge variant="success">{item.unread}</Badge>}</span>
        </button></li>)}</ul>
      </aside>
      <section className="messages-thread" aria-label="Conversation">
        <header className="messages-thread-head">{composing?<Label className="messages-to" htmlFor="message-to">To<Input id="message-to" type="tel" inputMode="tel" value={draftPeer} maxLength={30} placeholder="+447700900123" onChange={event=>setDraftPeer(event.target.value)}/></Label>
          :peer?<><div><h2>{active?.contactName||peer}</h2>{active?.contactName&&<p>{peer}</p>}</div><Button asChild variant="info-soft" size="sm"><Link href="/console"><Phone size={14}/>Open dialer</Link></Button></>
          :<div><h2>Select a conversation</h2></div>}</header>
        <div className="messages-scroll" ref={thread}>
          {!composing&&peer&&messages.length===0&&<p className="messages-hint">No messages in this conversation yet.</p>}
          {composing&&<p className="messages-hint">Enter a number in international format. Texts to numbers on your Do Not Call list are blocked, and anyone who replies STOP is added to it.</p>}
          {!composing&&messages.map(message=><div key={message.sid} className="messages-bubble" data-direction={message.direction} data-failed={["failed","undelivered"].includes(message.status)}>
            <p>{message.body}</p><span>{time(message.createdAt)}{statusLabel(message)&&` · ${statusLabel(message)}`}</span></div>)}
        </div>
        {(composing||peer)&&<form className="messages-composer" onSubmit={event=>{event.preventDefault();void send();}}>
          {senders.length>1&&<Select value={from} onValueChange={setFrom}><SelectTrigger aria-label="Send from" className="messages-from"><SelectValue placeholder="Send from"/></SelectTrigger><SelectContent>{senders.map(item=><SelectItem key={item.number} value={item.number}>{item.label} · {item.number}</SelectItem>)}</SelectContent></Select>}
          {senders.length===0&&<p className="messages-hint" role="alert">No texting number is set up. Add an SMS-capable Twilio number to TWILIO_SMS_NUMBERS.</p>}
          <Textarea aria-label="Message" value={body} maxLength={maxMessageLength} rows={3} placeholder="Write a message…" disabled={sending||!senders.length} onChange={event=>setBody(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&(event.metaKey||event.ctrlKey)){event.preventDefault();void send();}}}/>
          <div className="messages-composer-foot"><span>{body.length}/{maxMessageLength}{segments>1?` · ${segments} texts`:""} · Ctrl+Enter to send</span>
            <Button type="submit" disabled={sending||!body.trim()||!from}><Send size={16}/>{sending?"Sending…":"Send"}</Button></div>
        </form>}
      </section>
    </div>}
  </div>;
}

function MessagesTitle({action}:{action?:React.ReactNode}){
  return <div className="history-title"><div><p className="dialer-eyebrow"><span className="dialer-blink"/> VEILCALL / CONVERSATIONS</p><h1>Messages</h1><p>Text the people you call, and keep every reply next to their calls.</p></div>{action}</div>;
}
