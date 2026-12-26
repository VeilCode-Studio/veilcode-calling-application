'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {Headphones} from 'lucide-react';
import {Sheet,SheetClose,SheetContent,SheetDescription,SheetFooter,SheetHeader,SheetTitle} from '@/components/ui/sheet';
import {AudioDeviceSettings} from '@/components/console/audio-device-settings';
import {usePathname} from 'next/navigation';
import {ArrowUpRight,Bot,CalendarCheck,ChartNoAxesCombined,ChevronUp,CreditCard,FileCheck2,MessageSquareText,Phone,Settings2,ShieldCheck,Users} from 'lucide-react';
import {useFeatures} from '@/lib/use-features';
import {Button} from '@/components/ui/button';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {SidebarMenuButton,useSidebar} from '@/components/ui/sidebar';

const adminLinks=[
  {href:'/console/customers',label:'Customer access',icon:Users},
  {href:'/console/numbers/review',label:'Number requests',icon:FileCheck2},
  {href:'/console/costs',label:'Twilio balance & costs',icon:ChartNoAxesCombined},
];
export function WorkspaceMenu({admin=false,sidebar=false}:{admin?:boolean;sidebar?:boolean}){
  const pathname=usePathname(),{state,setOpenMobile}=useSidebar();
  const [audioOpen,setAudioOpen]=useState(false),trigger=useRef<HTMLButtonElement>(null),origin=useRef<HTMLElement|null>(null);
  function openAudio(){origin.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setAudioOpen(true);}
  useEffect(()=>{if(sidebar)return;const open=()=>openAudio();window.addEventListener('veilcall:open-audio-settings',open);return()=>window.removeEventListener('veilcall:open-audio-settings',open);},[sidebar]);
  const features=useFeatures();
  const active=admin&&adminLinks.some(item=>pathname.startsWith(item.href));
  const item=(href:string,label:string,Icon:typeof Users)=><DropdownMenuItem key={href} asChild><Link href={href} aria-current={pathname===href?'page':undefined} onClick={()=>setOpenMobile(false)}><Icon aria-hidden="true"/>{label}{pathname===href&&<span className="menu-current-indicator" aria-hidden="true"/>}</Link></DropdownMenuItem>;
  return <><DropdownMenu><DropdownMenuTrigger asChild>
    {sidebar?<SidebarMenuButton isActive={active} tooltip={admin?'Administration':'More options'} className="workspace-menu-trigger"><Settings2 aria-hidden="true"/><span>{admin?'Administration':'More options'}</span><ChevronUp className="ml-auto" aria-hidden="true"/></SidebarMenuButton>
      :<Button ref={trigger} variant="ghost" size="icon" className="workspace-menu-header" aria-label="Workspace menu"><Settings2 aria-hidden="true"/></Button>}
  </DropdownMenuTrigger><DropdownMenuContent side={sidebar?(state==='collapsed'?'right':'top'):'bottom'} align={sidebar?'start':'end'} className="workspace-navigation-menu">
    {!sidebar&&(features.messages||features.agents)&&<><DropdownMenuLabel>Workspace</DropdownMenuLabel>{features.agents&&item('/console/agents','AI agents',Bot)}{features.agents&&item('/console/bookings','Bookings',CalendarCheck)}{features.messages&&item('/console/messages','Messages',MessageSquareText)}<DropdownMenuSeparator/></>}{!sidebar&&<><DropdownMenuLabel>Account</DropdownMenuLabel>{item('/console/billing','Billing & credit',CreditCard)}{item('/console/numbers','My phone numbers',Phone)}{item('/account/data','Your data',FileCheck2)}<DropdownMenuItem onSelect={openAudio}><Headphones aria-hidden="true"/>Audio settings</DropdownMenuItem><DropdownMenuSeparator/></>}
    {admin&&<><DropdownMenuLabel>Administration</DropdownMenuLabel>{adminLinks.slice(0,2).map(link=>item(link.href,link.label,link.icon))}<DropdownMenuLabel>Operations</DropdownMenuLabel>{item('/console/costs','Twilio balance & costs',ChartNoAxesCombined)}{item('/console/billing#pilot-setup','Billing controls',ShieldCheck)}<DropdownMenuSeparator/></>}
    <DropdownMenuLabel>VeilCall</DropdownMenuLabel>{item('/legal/terms','Service policies',FileCheck2)}{item('/','Visit website',ArrowUpRight)}
  </DropdownMenuContent></DropdownMenu><Sheet open={audioOpen} onOpenChange={setAudioOpen}><SheetContent className="audio-settings-sheet" onInteractOutside={event=>event.preventDefault()} onCloseAutoFocus={event=>{event.preventDefault();const target=origin.current?.isConnected?origin.current:trigger.current;target?.focus();}}><SheetHeader><SheetTitle>Audio settings</SheetTitle><SheetDescription>Check your devices before the next conversation.</SheetDescription></SheetHeader><div className="audio-settings-body">{audioOpen&&<AudioDeviceSettings/>}</div><SheetFooter><p>Device choices stay in this browser.</p><SheetClose asChild><Button variant="outline">Done</Button></SheetClose></SheetFooter></SheetContent></Sheet></>;
}
