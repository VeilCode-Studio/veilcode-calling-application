'use client';
import {useId} from 'react';
import {Plus,Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {NativeSelect,NativeSelectOption} from '@/components/ui/native-select';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Switch} from '@/components/ui/switch';
import {bookingIntervals,bookingLimits,bookingModes,weekdays,type BookingMode,type BookingSettings} from '@/lib/booking-values';
import './bookings-workspace.css';

const zones=()=>Intl.supportedValuesOf('timeZone');
export function BookingEditor({settings,onChange}:{settings:BookingSettings;onChange:(settings:BookingSettings)=>void}){
  const id=useId(),set=(patch:Partial<BookingSettings>)=>onChange({...settings,...patch}),{mode,services,details,hours}=settings;
  const numeric=(name:'capacity'|'noticeHours'|'horizonDays',label:string,min:number,max:number,hint:string)=><div className="agents-field"><Label htmlFor={`${id}-${name}`}>{label}</Label><Input id={`${id}-${name}`} type="number" min={min} max={max} value={settings[name]} aria-describedby={`${id}-${name}-hint`} onChange={event=>set({[name]:Math.trunc(Number(event.target.value))})}/><p id={`${id}-${name}-hint`}>{hint}</p></div>;
  const list=zones(),timezones=list.includes(settings.timezone)?list:[settings.timezone,...list];
  return <div className="agents-form">
    <div className="agents-row"><div className="agents-field"><Label id={`${id}-mode`}>Bookings</Label><Select value={mode} onValueChange={value=>set({mode:value as BookingMode,...(value!=='off'&&settings.mode==='off'&&!services.length?{timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||settings.timezone}:{})})}><SelectTrigger aria-labelledby={`${id}-mode`}><SelectValue/></SelectTrigger><SelectContent>{bookingModes.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select><p>{bookingModes.find(item=>item.value===mode)!.detail}</p></div>
      {mode!=='off'&&<div className="agents-field"><Label htmlFor={`${id}-zone`}>Time zone</Label><NativeSelect id={`${id}-zone`} value={settings.timezone} onChange={event=>set({timezone:event.target.value})}>{timezones.map(zone=><NativeSelectOption key={zone} value={zone}>{zone.replaceAll('_',' ')}</NativeSelectOption>)}</NativeSelect><p>Every time the agent says is in this zone.</p></div>}</div>
    {mode!=='off'&&<>
      <div className="agents-section-head"><div><h3>Services</h3><p>What callers can ask for, and how long each one takes in minutes.</p></div></div>
      {services.length>0&&<ul className="bookings-items">{services.map((item,index)=><li key={item.id}><Input aria-label={`Service ${index+1} name`} value={item.name} maxLength={bookingLimits.serviceName} placeholder="Haircut" onChange={event=>set({services:services.map(other=>other.id===item.id?{...other,name:event.target.value}:other)})}/>
        <label><Input type="number" min={5} max={1440} step={5} aria-label={`${item.name||`Service ${index+1}`} length in minutes`} value={item.minutes} onChange={event=>set({services:services.map(other=>other.id===item.id?{...other,minutes:Math.trunc(Number(event.target.value))}:other)})}/>min</label>
        <Button variant="ghost" size="icon" aria-label={`Remove ${item.name||`service ${index+1}`}`} onClick={()=>set({services:services.filter(other=>other.id!==item.id)})}><Trash2 aria-hidden="true"/></Button></li>)}</ul>}
      <div><Button variant="outline" disabled={services.length>=bookingLimits.services} onClick={()=>set({services:[...services,{id:crypto.randomUUID(),name:'',minutes:30}]})}><Plus aria-hidden="true"/>Add service</Button></div>
      <div className="agents-section-head"><div><h3>Details to collect</h3><p>The agent always takes a name and has the caller&apos;s number. Add anything else you need, such as an address.</p></div></div>
      {details.length>0&&<ul className="bookings-items">{details.map((item,index)=><li key={item.id}><Input aria-label={`Detail ${index+1}`} value={item.label} maxLength={bookingLimits.detailLabel} placeholder="Address of the job" onChange={event=>set({details:details.map(other=>other.id===item.id?{...other,label:event.target.value}:other)})}/>
        <label><Checkbox checked={item.required} onCheckedChange={value=>set({details:details.map(other=>other.id===item.id?{...other,required:value===true}:other)})}/>Required</label>
        <Button variant="ghost" size="icon" aria-label={`Remove ${item.label||`detail ${index+1}`}`} onClick={()=>set({details:details.filter(other=>other.id!==item.id)})}><Trash2 aria-hidden="true"/></Button></li>)}</ul>}
      <div><Button variant="outline" disabled={details.length>=bookingLimits.details} onClick={()=>set({details:[...details,{id:crypto.randomUUID(),label:'',required:true}]})}><Plus aria-hidden="true"/>Add detail</Button></div>
    </>}
    {mode==='appointment'&&<>
      <div className="agents-section-head"><div><h3>Opening hours</h3><p>The agent only offers times that finish before you close.</p></div></div>
      <ul className="bookings-hours">{[1,2,3,4,5,6,0].map(day=>{const open=hours[day],change=(value:BookingSettings['hours'][number])=>set({hours:hours.map((other,index)=>index===day?value:other)});return <li key={day}><Label><Switch checked={!!open} onCheckedChange={value=>change(value?{open:'09:00',close:'17:00'}:null)}/>{weekdays[day]}</Label>
        <div>{open?<><Input type="time" aria-label={`${weekdays[day]} opens`} value={open.open} onChange={event=>change({...open,open:event.target.value})}/>to<Input type="time" aria-label={`${weekdays[day]} closes`} value={open.close} onChange={event=>change({...open,close:event.target.value})}/></>:'Closed'}</div></li>;})}</ul>
      <div className="bookings-numbers">{numeric('capacity','Bookings at once',1,200,'Staff, chairs or tables.')}
        <div className="agents-field"><Label id={`${id}-interval`}>Start times</Label><Select value={String(settings.interval)} onValueChange={value=>set({interval:Number(value)})}><SelectTrigger aria-labelledby={`${id}-interval`}><SelectValue/></SelectTrigger><SelectContent>{bookingIntervals.map(value=><SelectItem key={value} value={String(value)}>Every {value} min</SelectItem>)}</SelectContent></Select></div>
        {numeric('noticeHours','Notice needed',0,336,'In hours.')}{numeric('horizonDays','Book ahead',1,365,'In days.')}</div>
    </>}
  </div>;
}
