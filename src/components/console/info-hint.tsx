"use client";
import {useState,type ReactNode} from 'react';
import {Info} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Tooltip,TooltipContent,TooltipProvider,TooltipTrigger} from '@/components/ui/tooltip';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
export function InfoHint({label,children}:{label:string;children:ReactNode}){
 const [open,setOpen]=useState(false),[hover,setHover]=useState(false);
 return <Popover open={open} onOpenChange={setOpen}><TooltipProvider delayDuration={250}><Tooltip open={!open&&hover} onOpenChange={setHover}><TooltipTrigger asChild><PopoverTrigger asChild><Button type="button" variant="ghost" className="account-help-label"><Info size={14} aria-hidden="true"/>{label}</Button></PopoverTrigger></TooltipTrigger><TooltipContent side="top" sideOffset={8} className="account-help-tooltip">{children}</TooltipContent></Tooltip></TooltipProvider><PopoverContent sideOffset={8} align="start" className="account-help-popover" aria-label={label}><strong>{label}</strong><div>{children}</div><Button variant="outline" size="sm" onClick={()=>setOpen(false)}>Got it</Button></PopoverContent></Popover>;
}
