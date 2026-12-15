"use client";
import {CustomerInboundAdmin} from '@/components/console/customer-inbound-settings';
import {Badge} from '@/components/ui/badge';
import {WorkspaceSkeleton} from '@/components/console/workspace-skeleton';
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Phone, RefreshCw,PhoneCall,Hourglass,CheckCircle2,Activity,Eye,Filter } from "lucide-react";
import {AdminMetrics,AdminSearch,AdminIdentity} from './admin-design';
import {CountryFlag} from './country-flag';
import './number-request-directory.css';
import {InfoHint} from './info-hint';
import {statusPillVariant} from '@/lib/status-pill';
import {Tabs,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {Table,TableHeader,TableHead,TableBody,TableRow,TableCell} from '@/components/ui/table';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import './account-workspace.css';import './admin-workspace.css';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NumberReviewDialog } from "@/components/console/number-review-dialog";
import { numberStatusLabels, type NumberRequest, type NumberReviewInput } from "@/lib/number-types";

export function NumberAdmin() {
  const [requests,setRequests]=useState<NumberRequest[]>([]);const [status,setStatus]=useState("all");
  const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [selected,setSelected]=useState<NumberRequest|null>(null);
  const load=useCallback(async(signal?:AbortSignal)=>{
    const response=await fetch("/api/onboarding/admin?status=all",{cache:"no-store",signal});const data=await response.json();
    if(!response.ok)throw new Error(data.error || "Number requests could not be loaded.");if(signal?.aborted)return;setRequests(data.requests);setError("");
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    async function initialize(){try{await load(controller.signal);}catch(error){if(!controller.signal.aborted)setError((error as Error).message);}finally{if(!controller.signal.aborted)setLoading(false);}}
    void initialize();return()=>controller.abort();
  },[load]);
  function refresh(){setLoading(true);void load().catch(error=>setError((error as Error).message)).finally(()=>setLoading(false));}
  async function review(input:NumberReviewInput) {
    if(!selected)return;
    const response=await fetch(`/api/onboarding/admin/${selected.id}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
    const data=await response.json();if(!response.ok)throw new Error(data.error || "The review could not be saved.");await load();
  }
  const [search,setSearch]=useState(''),[kind,setKind]=useState('all'),[country,setCountry]=useState('all'),[detail,setDetail]=useState<NumberRequest|null>(null);
  const visible=requests.filter(item=>(status==='all'||item.status===status)&&(kind==='all'||item.kind===kind)&&(country==='all'||item.numberCountry===country)&&[item.business.businessName,item.business.contactName,item.label,item.phone||'',item.id].some(value=>value.toLowerCase().includes(search.toLowerCase())));
  return <main className="shell account-workspace admin-workspace number-review-page"><header className="account-page-heading"><div><p className="account-eyebrow">OWNER / NUMBER ADMINISTRATION</p><h1>Number requests</h1><p>Review ownership checks and assign provisioned business numbers.</p></div><div className="account-heading-actions"><Button asChild variant="outline"><Link href="/console/numbers"><ArrowLeft size={16}/>Your numbers</Link></Button><Button variant="info-soft" disabled={loading} onClick={refresh}><RefreshCw size={16}/>Refresh</Button></div></header>
    {error&&<p className="number-error" role="alert">{error}</p>}
    {!loading&&!error&&<AdminMetrics items={[{label:'Loaded requests',value:requests.length,icon:<PhoneCall/>},{label:'Awaiting review',value:requests.filter(row=>row.status==='pending').length,icon:<Hourglass/>,tone:'amber'},{label:'Setup in progress',value:requests.filter(row=>['approved','verifying','failed'].includes(row.status)).length,icon:<Activity/>,tone:'blue'},{label:'Completed',value:requests.filter(row=>['verified','fulfilled'].includes(row.status)).length,icon:<CheckCircle2/>}]}/>}
    <div className="account-help-row"><InfoHint label="Review workflow">Approve an ownership check or assign a Twilio number already provisioned for the customer. These actions do not purchase a number, grant account access or activate a subscription.</InfoHint><InfoHint label="List coverage">The latest 50 requests are loaded, with pending reviews first. Counts, search and filters apply to this sample. Approved means setup may continue; verified and fulfilled mean completed.</InfoHint></div>
    <Card className="admin-directory number-request-directory"><CardContent><Tabs value={status} onValueChange={setStatus}><TabsList variant="line" className="admin-status-tabs" aria-label="Number request status"><TabsTrigger value="all">All ({requests.length})</TabsTrigger><TabsTrigger value="pending">Awaiting ({requests.filter(row=>row.status==='pending').length})</TabsTrigger><TabsTrigger value="approved">Approved ({requests.filter(row=>row.status==='approved').length})</TabsTrigger><TabsTrigger value="fulfilled">Assigned ({requests.filter(row=>row.status==='fulfilled').length})</TabsTrigger></TabsList></Tabs><div className="admin-filterbar"><AdminSearch value={search} onChange={setSearch} label="Search customer, number or request ID"/><Select value={status} onValueChange={setStatus}><SelectTrigger aria-label="Request status"><Filter size={16} aria-hidden="true"/><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{Object.entries(numberStatusLabels).map(([value,label])=><SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select><Select value={kind} onValueChange={setKind}><SelectTrigger aria-label="Request type"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All types</SelectItem><SelectItem value="new">New number</SelectItem><SelectItem value="existing">Existing caller ID</SelectItem></SelectContent></Select><Select value={country} onValueChange={setCountry}><SelectTrigger aria-label="Number country"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All countries</SelectItem>{[...new Set(requests.map(row=>row.numberCountry))].sort().map(value=><SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
    {loading?<WorkspaceSkeleton label="Loading number requests"/>:!visible.length?<div className="admin-empty"><Phone size={32}/><h2>No requests match this view</h2><p>Try another customer, status or country.</p></div>:<Table><colgroup>{[17,18,11,12,20,22].map((width,index)=><col key={index} style={{width:width+'%'}}/>)}</colgroup><TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Request</TableHead><TableHead>Country</TableHead><TableHead>Submitted</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>{visible.map(item=><TableRow key={item.id} data-status={item.status}><TableCell className="admin-primary-cell"><AdminIdentity name={item.business.businessName} detail={item.business.contactName}/></TableCell><TableCell data-label="Request"><strong>{item.label}</strong><span className="admin-cell-secondary">{item.kind==='new'?'New business number':'Existing caller ID'}{item.phone&&' / '+item.phone}</span></TableCell><TableCell data-label="Country"><span className="request-country"><CountryFlag country={item.numberCountry}/>{item.numberCountry}</span></TableCell><TableCell data-label="Submitted"><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString(undefined,{dateStyle:'medium'})}</time></TableCell><TableCell className="admin-status-cell"><Badge variant={statusPillVariant(item.status)}>{numberStatusLabels[item.status]}</Badge></TableCell><TableCell className="admin-actions-cell"><Button size="sm" variant="outline" onClick={()=>setDetail(item)}><Eye size={14}/>Details</Button>{!['rejected','revoked'].includes(item.status)&&<Button size="sm" variant={item.status==='pending'?'default':'outline'} onClick={()=>setSelected(item)}>Review</Button>}</TableCell></TableRow>)}</TableBody></Table>}
</CardContent></Card>
    <CustomerInboundAdmin/>
    <Dialog open={!!detail} onOpenChange={open=>{if(!open)setDetail(null);}}><DialogContent className="admin-detail-dialog"><DialogHeader><DialogTitle>{detail?.label}</DialogTitle><DialogDescription>Number request details and latest response.</DialogDescription></DialogHeader>{detail&&<><AdminIdentity name={detail.business.businessName} detail={detail.business.contactName}/><Badge variant={statusPillVariant(detail.status)}>{numberStatusLabels[detail.status]}</Badge><dl className="admin-detail-facts"><div><dt>Number / country</dt><dd>{detail.phone||detail.numberCountry}</dd></div><div><dt>Intended use</dt><dd>{detail.business.purpose}</dd></div><div><dt>Additional details</dt><dd>{detail.details||'None provided'}</dd></div><div><dt>Review note</dt><dd>{detail.reviewNote||'No review note'}</dd></div><div><dt>Request reference</dt><dd>{detail.id}</dd></div></dl>{!['rejected','revoked'].includes(detail.status)&&<Button onClick={()=>{setSelected(detail);setDetail(null);}}>Review request</Button>}</>}</DialogContent></Dialog>
    {selected && <NumberReviewDialog key={`${selected.id}:${selected.revision}`} item={selected} onClose={()=>setSelected(null)} onSave={review}/>}
  </main>;
}
