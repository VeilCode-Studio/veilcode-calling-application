"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, MessageSquarePlus, MessageSquareText, Phone, RefreshCw, RotateCcw, Send, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WorkspaceSkeleton } from "@/components/console/workspace-skeleton";
import { ContactPicker } from "@/components/console/contact-picker";
import { failureReason, isFailedMessage, isPhonePeer, maxMessageLength, messageSegments, type Conversation, type TextMessage } from "@/lib/message-values";
import type { CallerIdOption } from "@/lib/caller-id-types";
import "./messages-workspace.css";

const time=(value:string)=>new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
const pendingStatuses=["accepted","queued","sending","scheduled"];
const statusLabel=(message:TextMessage)=>message.direction==="inbound"?"":message.status==="delivered"?"Delivered":isFailedMessage(message)?"Not delivered":message.status==="sent"?"Sent":"Sending…";
type Notice={peer:string;name:string;reason:string|null};

export function MessagesWorkspace({available,initialPeer,initialName=null}:{available:boolean;initialPeer:string|null;initialName?:string|null}){
  const [senders,setSenders]=useState<CallerIdOption[]>([]);
  const [conversations,setConversations]=useState<Conversation[]>([]);
  const [messages,setMessages]=useState<TextMessage[]>([]);
  const [peer,setPeer]=useState<string|null>(initialPeer),[draftPeer,setDraftPeer]=useState(initialPeer??"+"),[draftName,setDraftName]=useState("");
  const [composing,setComposing]=useState(!initialPeer);
  const [from,setFrom]=useState(""),[body,setBody]=useState("");
  const [loading,setLoading]=useState(available),[sending,setSending]=useState(false);
  const [error,setError]=useState(""),[sendError,setSendError]=useState(""),[notice,setNotice]=useState<Notice|null>(null),[pending,setPending]=useState(false);
  const thread=useRef<HTMLDivElement>(null),editor=useRef<HTMLTextAreaElement>(null);
  // Failures already seen, so only texts that fail while the page is open raise an alert.
  const seenFailures=useRef<Set<string>|null>(null),loadedPeer=useRef<string|null>(null);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch(`/api/messages${peer?`?peer=${encodeURIComponent(peer)}`:""}`,{cache:"no-store",signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Messages are unavailable.");
    if(signal?.aborted)return;
    const list:Conversation[]=data.conversations??[],thread:TextMessage[]=peer?data.messages??[]:[];
    const failures:[string,Notice][]=[
      ...thread.filter(isFailedMessage).map(message=>[`m:${message.sid}`,{peer:message.peer,name:"",reason:failureReason(message.errorCode)}] as [string,Notice]),
      ...list.filter(item=>isFailedMessage({direction:item.lastDirection,status:item.lastStatus})).map(item=>[`c:${item.peer}:${item.lastAt}`,{peer:item.peer,name:item.contactName||"",reason:null}] as [string,Notice]),
    ];
    const seen=seenFailures.current,quiet=!seen||loadedPeer.current!==peer;
    if(seen&&!quiet){
      const fresh=failures.find(([key])=>!seen.has(key));
      if(fresh){const name=fresh[1].name||list.find(item=>item.peer===fresh[1].peer)?.contactName||fresh[1].peer;setNotice({...fresh[1],name});}
    }else if(seen){
      // Opening a conversation should not alert for texts that failed before.
      const fresh=failures.find(([key])=>key.startsWith("c:")&&!seen.has(key));
      if(fresh)setNotice({...fresh[1],name:fresh[1].name||fresh[1].peer});
    }
    seenFailures.current=new Set([...(seen??[]),...failures.map(([key])=>key)]);loadedPeer.current=peer;
    setError("");setSenders(data.senders??[]);setConversations(list);setMessages(thread);
    setPending(thread.some(message=>message.direction==="outbound"&&[...pendingStatuses,"sent"].includes(message.status)&&Date.now()-Date.parse(message.createdAt)<120000));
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
    // Poll faster while a just-sent text is still on its way, so a failure shows quickly.
    const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void refresh(false);},pending?4000:10000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[available,load,pending]);
  useEffect(()=>{thread.current?.scrollTo({top:thread.current.scrollHeight});},[messages.length,peer]);
  function open(number:string){setPeer(number);setComposing(false);setError("");setSendError("");setBody("");if(notice?.peer===number)setNotice(null);}
  function startNew(){setComposing(true);setPeer(null);setDraftPeer("+");setDraftName("");setBody("");setSendError("");}
  function retry(message:TextMessage){setBody(message.body);setSendError("");editor.current?.focus();}
  async function send(){
    const to=(composing?draftPeer:peer??"").replace(/[\s()-]/g,"");
    setSending(true);setSendError("");
    try{
      const response=await fetch("/api/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({to,from,body})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"The message could not be sent. Please try again.");
      setBody("");
      if(data.to!==peer){setPeer(data.to);setComposing(false);}
      else await load();
    }catch(issue){setSendError(issue instanceof Error&&issue.message!=="Failed to fetch"?issue.message:"The message could not be sent. Check your connection and try again.");}
    finally{setSending(false);}
  }
  const active=conversations.find(item=>item.peer===peer);
  const peerName=active?.contactName||(peer===initialPeer?initialName:null);
  const canReply=composing||(!!peer&&isPhonePeer(peer));
  const segments=messageSegments(body.trim());
  if(!available)return <div className="contacts-page messages-page shell"><MessagesTitle/><div className="history-empty"><h2>Text messaging isn&apos;t available yet.</h2><p>Texting is being prepared for customer workspaces. Calls, follow-ups and call history work as usual.</p></div></div>;
  return <div className="contacts-page messages-page shell">
    <MessagesTitle action={<Button variant="info-soft" disabled={loading} onClick={()=>{setLoading(true);void load().catch(issue=>setError(issue instanceof Error?issue.message:"Messages are unavailable.")).finally(()=>setLoading(false));}}><RefreshCw aria-hidden="true"/>Refresh</Button>}/>
    {error&&<div className="review-message" role="alert">{error}</div>}
    {notice&&<Alert variant="destructive" className="messages-notice"><AlertCircle aria-hidden="true"/><AlertTitle>Text not delivered</AlertTitle>
      <AlertDescription><p>Your text to {notice.name} was not delivered.{notice.reason?` ${notice.reason}`:""}</p>
        <div className="messages-notice-actions">{notice.peer!==peer&&<Button size="sm" variant="outline" onClick={()=>open(notice.peer)}>View conversation</Button>}
          <Button size="sm" variant="ghost" onClick={()=>setNotice(null)}><X size={14}/>Dismiss</Button></div></AlertDescription></Alert>}
    {loading&&!conversations.length&&!messages.length?<WorkspaceSkeleton label="Loading messages"/>:
    <div className="messages-layout">
      <aside className="messages-list" aria-label="Conversations">
        <Button className="messages-new" onClick={startNew}><MessageSquarePlus size={17}/>New message</Button>
        {conversations.length===0&&<p className="messages-hint">No conversations yet. Start one with New message.</p>}
        <ul>{conversations.map(item=>{const failed=isFailedMessage({direction:item.lastDirection,status:item.lastStatus});return <li key={item.peer}><button type="button" className="messages-conversation" data-active={item.peer===peer} onClick={()=>open(item.peer)}>
          <span className="messages-avatar">{item.contactName?item.contactName.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join(""):<MessageSquareText size={17}/>}</span>
          <span className="messages-conversation-text"><strong>{item.contactName||item.peer}</strong><span>{failed?<em className="messages-failed-tag"><AlertCircle size={12} aria-hidden="true"/>Not delivered: </em>:item.lastDirection==="outbound"?"You: ":""}{item.lastBody}</span></span>
          <span className="messages-conversation-meta"><time dateTime={item.lastAt}>{new Date(item.lastAt).toLocaleDateString(undefined,{day:"numeric",month:"short"})}</time>{item.unread>0&&<Badge variant="success">{item.unread}</Badge>}</span>
        </button></li>;})}</ul>
      </aside>
      <section className="messages-thread" aria-label="Conversation">
        <header className="messages-thread-head">{composing?<div className="messages-to-row"><Label className="messages-to" htmlFor="message-to">To<Input id="message-to" type="tel" inputMode="tel" value={draftPeer} maxLength={30} placeholder="+447700900123" onChange={event=>{setDraftPeer(event.target.value);setDraftName("");}}/></Label>
            <ContactPicker onSelect={contact=>{if(conversations.some(item=>item.peer===contact.phone)){open(contact.phone);return;}setDraftPeer(contact.phone);setDraftName(contact.name);setSendError("");editor.current?.focus();}}/></div>
          :peer?<><div><h2>{peerName||peer}</h2>{peerName&&<p>{peer}</p>}</div>{canReply&&<Button asChild variant="info-soft" size="sm"><Link href="/console"><Phone size={14}/>Open dialer</Link></Button>}</>
          :<div><h2>Select a conversation</h2></div>}</header>
        <div className="messages-scroll" ref={thread}>
          {!composing&&peer&&messages.length===0&&!loading&&<p className="messages-hint">You haven&apos;t texted {peerName||peer} yet. Write your first message below.</p>}
          {composing&&<p className="messages-hint">{draftName?<>Texting <strong>{draftName}</strong>. </>:"Pick a saved contact or enter a number in international format. "}Texts to numbers on your Do Not Call list are blocked, and anyone who replies STOP is added to it.</p>}
          {!composing&&messages.map(message=>{const failed=isFailedMessage(message);return <div key={message.sid} className="messages-bubble" data-direction={message.direction} data-failed={failed}>
            <p>{message.body}</p><span>{time(message.createdAt)}{statusLabel(message)&&` · ${statusLabel(message)}`}</span>
            {failed&&<div className="messages-failure" role="note"><AlertCircle size={13} aria-hidden="true"/><span>{failureReason(message.errorCode)}</span><Button size="xs" variant="outline" onClick={()=>retry(message)}><RotateCcw/>Retry</Button></div>}
          </div>;})}
        </div>
        {peer&&!canReply&&<p className="messages-hint messages-no-reply">This sender uses a short code or name, so you can&apos;t reply from VeilCall.</p>}
        {canReply&&<form className="messages-composer" onSubmit={event=>{event.preventDefault();void send();}}>
          {senders.length>1&&<Select value={from} onValueChange={setFrom}><SelectTrigger aria-label="Send from" className="messages-from"><SelectValue placeholder="Send from"/></SelectTrigger><SelectContent>{senders.map(item=><SelectItem key={item.number} value={item.number}>{item.label} · {item.number}</SelectItem>)}</SelectContent></Select>}
          {senders.length===0&&<p className="messages-hint" role="alert">No texting number is set up. Add an SMS-capable Twilio number to TWILIO_SMS_NUMBERS.</p>}
          <Textarea ref={editor} aria-label="Message" aria-invalid={!!sendError} aria-describedby={sendError?"message-send-error":undefined} value={body} maxLength={maxMessageLength} rows={3} placeholder="Write a message…" disabled={sending||!senders.length} onChange={event=>{setBody(event.target.value);if(sendError)setSendError("");}} onKeyDown={event=>{if(event.key==="Enter"&&(event.metaKey||event.ctrlKey)){event.preventDefault();void send();}}}/>
          {sendError&&<p id="message-send-error" className="messages-send-error" role="alert"><AlertCircle size={15} aria-hidden="true"/>{sendError} Your message has been kept so you can try again.</p>}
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
