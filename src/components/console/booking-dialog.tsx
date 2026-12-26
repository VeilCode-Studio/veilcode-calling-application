'use client';
import {useId,useState} from 'react';
import {CalendarDays} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Calendar} from '@/components/ui/calendar';
import {Dialog,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import type {AgentRecord} from '@/lib/agent-values';
import {bookingLimits,spokenDate,zonedParts,type Booking} from '@/lib/booking-values';

const zoneName=(timezone:string)=>timezone.replaceAll('_',' ');
const asDate=(value:string)=>{const [year,month,day]=value.split('-').map(Number);return new Date(year,month-1,day);};
const asText=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
function When({date,time,timezone,onDate,onTime}:{date:string;time:string;timezone:string;onDate:(value:string)=>void;onTime:(value:string)=>void}){
  const id=useId(),[open,setOpen]=useState(false),today=asDate(zonedParts(new Date(),timezone).date);
  return <><div className="agents-row"><div className="agents-field"><Label htmlFor={`${id}-date`}>Date</Label><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button id={`${id}-date`} type="button" variant="outline" className="bookings-date"><CalendarDays aria-hidden="true"/>{date?spokenDate(date):'Choose a date'}</Button></PopoverTrigger>
    <PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" autoFocus weekStartsOn={1} today={today} defaultMonth={date?asDate(date):today} disabled={{before:today}} selected={date?asDate(date):undefined} onSelect={value=>{if(value){onDate(asText(value));setOpen(false);}}}/></PopoverContent></Popover></div>
    <div className="agents-field"><Label htmlFor={`${id}-time`}>Time</Label><Input id={`${id}-time`} type="time" value={time} onChange={event=>onTime(event.target.value)}/></div></div>
    <p className="agents-hint">Time zone: {zoneName(timezone)}</p></>;
}
export function ScheduleDialog({booking,busy,error,onClose,onSave}:{booking:Booking;busy:boolean;error:string;onClose:()=>void;onSave:(date:string,time:string)=>void}){
  const start=booking.startsAt?zonedParts(new Date(booking.startsAt),booking.timezone):null;
  const [date,setDate]=useState(start?.date??''),[time,setTime]=useState(start?.time??'');
  const confirming=booking.status==='requested';
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="agents-dialog"><DialogHeader><DialogTitle>{confirming?'Confirm this request':'Move this booking'}</DialogTitle>
    <DialogDescription>{booking.service} for {booking.customerName}.{booking.requestedFor&&` They asked for: ${booking.requestedFor}.`} VeilCall doesn&apos;t tell the customer, so let them know yourself.</DialogDescription></DialogHeader>
    <When date={date} time={time} timezone={booking.timezone} onDate={setDate} onTime={setTime}/>
    {error&&<p role="alert" className="agents-inline-error">{error}</p>}
    <DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button className="agents-primary" disabled={busy||!date||!time} onClick={()=>onSave(date,time)}>{busy?'Saving…':confirming?'Confirm booking':'Move booking'}</Button></DialogFooter></DialogContent></Dialog>;
}
export interface NewBookingInput {agentId:string;serviceId:string;date:string;time:string;customerName:string;phone:string;requestId:string}
export function AddBookingDialog({agents,busy,error,onClose,onSave}:{agents:AgentRecord[];busy:boolean;error:string;onClose:()=>void;onSave:(input:NewBookingInput)=>void}){
  const id=useId(),[requestId]=useState(()=>crypto.randomUUID());
  const [agentId,setAgentId]=useState(agents[0].id),[chosen,setChosen]=useState(agents[0].draft.bookings.services[0].id);
  const [date,setDate]=useState(''),[time,setTime]=useState(''),[customerName,setCustomerName]=useState(''),[phone,setPhone]=useState('');
  const settings=agents.find(item=>item.id===agentId)!.draft.bookings;
  return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}><DialogContent className="agents-dialog"><DialogHeader><DialogTitle>Add a booking</DialogTitle><DialogDescription>For someone who booked another way. The agent won&apos;t offer this time to callers.</DialogDescription></DialogHeader>
    <form className="agents-form" onSubmit={event=>{event.preventDefault();onSave({agentId,serviceId:chosen,date,time,customerName,phone,requestId});}}>
      <div className="agents-row"><div className="agents-field"><Label id={`${id}-agent`}>Business</Label><Select value={agentId} onValueChange={value=>{setAgentId(value);setChosen(agents.find(item=>item.id===value)!.draft.bookings.services[0].id);}}><SelectTrigger aria-labelledby={`${id}-agent`}><SelectValue/></SelectTrigger><SelectContent>{agents.map(item=><SelectItem key={item.id} value={item.id}>{item.draft.business||item.draft.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="agents-field"><Label id={`${id}-service`}>Service</Label><Select value={chosen} onValueChange={setChosen}><SelectTrigger aria-labelledby={`${id}-service`}><SelectValue/></SelectTrigger><SelectContent>{settings.services.map(item=><SelectItem key={item.id} value={item.id}>{item.name} ({item.minutes} min)</SelectItem>)}</SelectContent></Select></div></div>
      <When date={date} time={time} timezone={settings.timezone} onDate={setDate} onTime={setTime}/>
      <div className="agents-row"><div className="agents-field"><Label htmlFor={`${id}-name`}>Customer name</Label><Input id={`${id}-name`} value={customerName} maxLength={bookingLimits.customerName} onChange={event=>setCustomerName(event.target.value)}/></div>
        <div className="agents-field"><Label htmlFor={`${id}-phone`}>Phone (optional)</Label><Input id={`${id}-phone`} type="tel" value={phone} maxLength={30} placeholder="+44…" onChange={event=>setPhone(event.target.value)}/></div></div>
      {error&&<p role="alert" className="agents-inline-error">{error}</p>}
      <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" className="agents-primary" disabled={busy||!date||!time||!customerName.trim()}>{busy?'Saving…':'Add booking'}</Button></DialogFooter></form></DialogContent></Dialog>;
}
