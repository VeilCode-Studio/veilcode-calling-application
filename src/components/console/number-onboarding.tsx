"use client";
import Link from 'next/link';
import {useCallback,useEffect,useState} from 'react';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import {ArrowRight,Clock3,Copy,Globe2,Hourglass,MoreHorizontal,Phone,Plus,RefreshCw,Settings2,ShieldCheck} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Alert,AlertDescription,AlertTitle} from '@/components/ui/alert';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {WorkspaceSkeleton} from '@/components/console/workspace-skeleton';
import {BusinessProfileForm} from '@/components/console/business-profile-form';
import {NumberRequestForm} from '@/components/console/number-request-form';
import {NumberRequestCard} from '@/components/console/number-request-card';
import {AccessRequest} from '@/components/console/access-request';
import {CustomerInboundSettings} from '@/components/console/customer-inbound-settings';
import {VoicemailSettings} from '@/components/console/voicemail-settings';
import {InfoHint} from '@/components/console/info-hint';
import {useAccountUsage} from '@/components/console/account-usage';
import {numberStatusLabels,type NumberSetupSummary} from '@/lib/number-types';
import {statusPillVariant} from '@/lib/status-pill';
import './account-workspace.css';
export function NumberOnboarding(){
  const [summary,setSummary]=useState<NumberSetupSummary|null>(null);const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch("/api/onboarding",{cache:"no-store",signal});const data=await response.json();
    if(!response.ok)throw new Error(data.error || "Your number setup could not be loaded.");
    if(!signal?.aborted){setSummary(data);setError("");}
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    async function initialize(){try{await load(controller.signal);}catch(error){if(!controller.signal.aborted)setError((error as Error).message);}finally{if(!controller.signal.aborted)setLoading(false);}}
    void initialize();return()=>controller.abort();
  },[load]);
  const pendingVerification=Boolean(summary?.requests.some(item=>item.status==="verifying" && item.verification));
  useEffect(()=>{if(!pendingVerification)return;const timer=window.setInterval(()=>{void load().catch(error=>setError((error as Error).message));},5000);return()=>window.clearInterval(timer);},[load,pendingVerification]);
  function refresh(){void load().catch(error=>setError((error as Error).message));}
  async function save(path:string,method:string,body:unknown,notice:string) {
    setBusy(true);setMessage("");
    try {
      const response=await fetch(path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const data=await response.json();if(!response.ok)throw new Error(data.error || "The change could not be saved.");
      await load();setMessage(notice);
    } finally {setBusy(false);}
  }
  const [tab,setTab]=useState('numbers'),[requestOpen,setRequestOpen]=useState(false),[selectedRequest,setSelectedRequest]=useState<string|null>(null);
  const usage=useAccountUsage(!!summary?.operatorApproved);
  const numbers=summary?[...new Map([...summary.legacyCallerIds.map(row=>({...row,status:'active',source:'managed'})),...summary.identities].map(row=>[row.number,row])).values()]:[];
  const active=numbers.filter(row=>row.status==='active');
  const regions=[...new Set(active.map(row=>parsePhoneNumberFromString(row.number)?.country).filter(Boolean))];
  const pending=summary?.requests.filter(row=>['pending','approved','verifying','failed'].includes(row.status)).length??0;
  const selected=summary?.requests.find(row=>row.id===selectedRequest);
  const countryLabel=(number:string)=>{const parsed=parsePhoneNumberFromString(number);return parsed?.country?`${new Intl.DisplayNames(['en'],{type:'region'}).of(parsed.country)} (+${parsed.countryCallingCode})`:'International number';};
  const requestCards=summary?.requests.map(item=><NumberRequestCard key={item.id} item={item} busy={busy} verificationEnabled={summary.verificationEnabled} onVerify={()=>save(`/api/onboarding/numbers/${item.id}/verify`,'POST',{consent:true},'Verification requested. Answer the call and enter the code shown.')}/>);
  return <main className="shell number-setup-page account-workspace numbers-redesign"><header className="account-page-heading"><div><p className="account-eyebrow">YOUR ACCOUNT / YOUR CALLING IDENTITY</p><h1>My phone numbers</h1><p>Manage your numbers, requests and call handling in one place.</p></div><Button className="account-primary" disabled={busy||!summary} onClick={()=>setRequestOpen(true)}><Plus size={18}/>Request a number</Button></header>
    {loading&&<WorkspaceSkeleton variant="billing" label="Loading your phone numbers"/>}
    {error&&<Alert variant="destructive"><AlertTitle>Number setup unavailable</AlertTitle><AlertDescription>{error}<Button variant="outline" onClick={refresh}>Try again</Button></AlertDescription></Alert>}
    {summary&&<>
      {!summary.operatorApproved&&<AccessRequest profileReady={!!summary.profile}/>}
      <section className="account-metrics" aria-label="Number overview">{[{label:'Active numbers',value:active.length,icon:Phone,tone:'green',detail:'Ready for calling'},{label:'Pending requests',value:pending,icon:Hourglass,tone:'amber',detail:'Awaiting completion'},{label:'Number regions',value:regions.length,icon:ShieldCheck,tone:'green',detail:regions.join(', ')||'No active numbers'},{label:'Total calls (30 days)',value:usage.loading?'--':usage.error?'Unavailable':usage.data?.calls??'--',icon:Clock3,tone:'violet',detail:'Your calling activity'}].map(metric=><Card className="account-metric" data-tone={metric.tone} key={metric.label}><CardContent><span className="account-metric-icon"><metric.icon size={25}/></span><div><h2>{metric.label}</h2><strong>{metric.value}</strong><span>{metric.detail}</span></div></CardContent></Card>)}</section>
      <div className="account-help-row"><InfoHint label="Caller ID & incoming calls">Verified external numbers can be used as outgoing caller ID. Incoming calls to those numbers stay with your existing provider. Receiving calls in VeilCall requires a Twilio-owned number configured for incoming service.</InfoHint><InfoHint label="Number regions">Regions describe your active phone numbers. They do not confirm destination permissions or regulatory approval.</InfoHint>{usage.error&&<InfoHint label="Usage unavailable">{usage.error}</InfoHint>}<Button variant="ghost" size="sm" disabled={busy} onClick={()=>{refresh();usage.refresh();}}><RefreshCw size={14}/>Refresh</Button></div>
      <div className="numbers-layout"><div className="numbers-primary"><Card className="numbers-hub"><Tabs value={tab} onValueChange={setTab}><TabsList variant="line" aria-label="Phone number sections"><TabsTrigger value="numbers"><Phone size={17}/>Your numbers ({numbers.length})</TabsTrigger><TabsTrigger value="requests"><Clock3 size={17}/>Requests ({summary.requests.length})</TabsTrigger><TabsTrigger value="settings"><Settings2 size={17}/>Settings</TabsTrigger></TabsList><CardContent>
        <TabsContent value="numbers"><div className="account-number-list">{numbers.length===0?<div className="account-empty"><Phone size={30}/><h2>No calling numbers yet.</h2><Button variant="outline" onClick={()=>setRequestOpen(true)}>Add your first number</Button></div>:numbers.map(number=><article className="account-number-row" key={number.number}><span className="account-number-icon"><Phone size={24}/></span><div className="account-number-identity"><h2>{number.label}</h2><p>{number.number}</p><span><Globe2 size={13}/>{countryLabel(number.number)}</span></div><Badge variant={number.status==='active'?'success':'destructive'}>{number.status==='active'?'Ready':'Disabled'}</Badge><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon-sm" aria-label={`Options for ${number.label}`}><MoreHorizontal size={17}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={()=>{void (navigator.clipboard?.writeText(number.number)??Promise.reject(new Error("Clipboard unavailable"))).then(()=>setMessage('Phone number copied.')).catch(()=>setMessage('The number could not be copied. Select and copy it manually.'));}}><Copy size={14}/>Copy number</DropdownMenuItem><DropdownMenuItem asChild><Link href="/console"><Phone size={14}/>Open dialer</Link></DropdownMenuItem><DropdownMenuItem onSelect={()=>setTab('settings')}><Settings2 size={14}/>Number settings</DropdownMenuItem></DropdownMenuContent></DropdownMenu></article>)}</div></TabsContent>
        <TabsContent value="requests"><div className="account-section-heading"><h2>Your requests</h2><InfoHint label="Request statuses">Approval, number assignment and phone ownership verification are separate steps. Open a request to see its current action.</InfoHint></div>{summary.requests.length?<div className="account-request-cards">{requestCards}</div>:<div className="account-empty"><Clock3 size={26}/><p>No requests yet.</p></div>}</TabsContent>
        <TabsContent value="settings"><div className="account-section-heading"><h2>Profile details</h2><InfoHint label="Why we ask">These details identify who uses the number and support the provider&apos;s number requirements. Updating them does not buy a number or change your current calling identity.</InfoHint></div><BusinessProfileForm key={JSON.stringify(summary.profile)} profile={summary.profile} busy={busy} onSave={input=>save('/api/onboarding/profile','PUT',input,'Profile details saved.')}/>{summary.operatorApproved&&<CustomerInboundSettings/>}</TabsContent>
      </CardContent></Tabs></Card>
      {tab==='numbers'&&summary.requests.length>0&&<Card className="account-request-preview"><CardHeader><CardTitle>Your requests</CardTitle><Button variant="link" size="sm" onClick={()=>setTab('requests')}>View all requests<ArrowRight size={14}/></Button></CardHeader><CardContent>{summary.requests.slice(0,3).map(item=><Button variant="ghost" className="account-request-preview-row" key={item.id} onClick={()=>setSelectedRequest(item.id)}><span className="account-number-icon"><Phone size={20}/></span><span><strong>{item.label}</strong><small>{item.phone||`${item.numberCountry} / New number request`}</small></span><Badge variant={statusPillVariant(item.status)}>{numberStatusLabels[item.status]}</Badge><ArrowRight size={14}/></Button>)}</CardContent></Card>}
      </div><aside className="numbers-secondary">{summary.operatorApproved&&<VoicemailSettings/>}</aside></div>
      {message&&<p className="account-feedback" role="status">{message}</p>}
      {summary.admin&&<Card className="account-admin-shortcut"><CardContent><ShieldCheck size={23}/><div><h2>Number administration</h2><InfoHint label="Owner controls">Review profiles, approve verification and assign numbers already provisioned in Twilio.</InfoHint></div><Button asChild variant="outline"><Link href="/console/numbers/review">Review requests<ArrowRight size={14}/></Link></Button></CardContent></Card>}
      <Dialog open={requestOpen} onOpenChange={open=>{if(!busy)setRequestOpen(open);}}><DialogContent className="account-request-dialog"><DialogHeader><DialogTitle>{summary.profile?'Request a calling number':'Complete your profile'}</DialogTitle><DialogDescription>{summary.profile?'Use a number you control or request a dedicated business number.':'Save your details before choosing a calling number.'}</DialogDescription></DialogHeader>{summary.profile?<NumberRequestForm busy={busy} newNumbersEnabled={summary.newNumberRequestsEnabled===true} onSubmit={async input=>{await save('/api/onboarding/numbers','POST',input,'Number request submitted.');setRequestOpen(false);setTab('requests');}}/>:<BusinessProfileForm profile={summary.profile} busy={busy} onSave={input=>save('/api/onboarding/profile','PUT',input,'Profile details saved.')}/>}</DialogContent></Dialog>
      <Dialog open={!!selected} onOpenChange={open=>{if(!busy&&!open)setSelectedRequest(null);}}><DialogContent className="account-request-dialog"><DialogHeader><DialogTitle>Number request</DialogTitle><DialogDescription>{selected?.label}</DialogDescription></DialogHeader>{selected&&<NumberRequestCard item={selected} busy={busy} verificationEnabled={summary.verificationEnabled} onVerify={()=>save(`/api/onboarding/numbers/${selected.id}/verify`,'POST',{consent:true},'Verification requested.')}/>}</DialogContent></Dialog>
    </>}
  </main>;
}
