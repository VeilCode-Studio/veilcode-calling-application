"use client";
import { useEffect, useState } from "react";
import { BookUser, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Contact } from "@/lib/contact-types";

// Searchable list of the operator's saved contacts. Contacts on the Do Not
// Call list are shown but cannot be picked.
export function ContactPicker({onSelect}:{onSelect:(contact:Contact)=>void}){
  const [open,setOpen]=useState(false);
  const [search,setSearch]=useState("");
  const [contacts,setContacts]=useState<Contact[]>([]);
  const [state,setState]=useState<"idle"|"loading"|"error">("idle");
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const timer=window.setTimeout(async()=>{
      setState("loading");
      try{
        const response=await fetch(`/api/contacts?search=${encodeURIComponent(search.trim())}`,{cache:"no-store",signal:controller.signal});
        const data=await response.json();
        if(!response.ok)throw new Error();
        setContacts(data.items??[]);setState("idle");
      }catch{if(!controller.signal.aborted)setState("error");}
    },search?250:0);
    return ()=>{controller.abort();window.clearTimeout(timer);};
  },[open,search]);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button type="button" variant="outline" size="sm" className="messages-pick"><BookUser size={15}/>Contacts</Button></PopoverTrigger>
    <PopoverContent align="end" className="contact-picker">
      <label className="contact-picker-search"><Search size={15} aria-hidden="true"/><Input autoFocus value={search} maxLength={120} placeholder="Search name, company or number" aria-label="Search contacts" onChange={event=>setSearch(event.target.value)}/></label>
      <div className="contact-picker-list" role="listbox" aria-label="Contacts" aria-busy={state==="loading"}>
        {state==="error"&&<p className="contact-picker-note" role="alert">Contacts could not be loaded. Close and try again.</p>}
        {state!=="error"&&contacts.length===0&&<p className="contact-picker-note">{state==="loading"?"Loading contacts…":search?"No contacts match.":"No contacts saved yet."}</p>}
        {contacts.map(contact=><button key={contact.id} type="button" role="option" aria-selected={false} className="contact-picker-item" disabled={contact.doNotCall}
          onClick={()=>{onSelect(contact);setOpen(false);setSearch("");}}>
          <strong>{contact.name}</strong>
          <span>{contact.phone}{contact.company?` · ${contact.company}`:""}{contact.doNotCall?" · Do not contact":""}</span>
        </button>)}
      </div>
    </PopoverContent>
  </Popover>;
}
