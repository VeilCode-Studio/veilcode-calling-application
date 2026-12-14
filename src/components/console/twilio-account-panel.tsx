'use client';
import {useEffect,useState} from 'react';
import {CreditCard,Landmark,RefreshCw} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardHeader,CardTitle,CardDescription} from '@/components/ui/card';
import {Label} from '@/components/ui/label';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@/components/ui/select';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '@/components/ui/table';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {WorkspaceSkeleton} from '@/components/console/workspace-skeleton';
import type {TwilioAccountReport} from '@/lib/twilio-account-types';

function monthOptions(){const now=new Date();return Array.from({length:24},(_,index)=>{const date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-index,1));return {value:date.toISOString().slice(0,7),label:date.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})};});}
const amount=(value:string|null,currency:string|null)=>value!==null&&currency?new Intl.NumberFormat('en-US',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:6}).format(Number(value)):'Unavailable';
export function TwilioAccountPanel(){
  const [months]=useState(monthOptions),[month,setMonth]=useState(()=>monthOptions()[1].value),[report,setReport]=useState<TwilioAccountReport|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  useEffect(()=>{const controller=new AbortController();async function load(){try{const response=await fetch(`/api/admin/twilio-account?month=${month}`,{cache:'no-store',signal:controller.signal}),data=await response.json();if(!response.ok)throw new Error(data.error||'Account data unavailable.');if(!controller.signal.aborted){setReport(data);setError('');}}catch(issue){if(!controller.signal.aborted){setError(issue instanceof Error?issue.message:'Account data unavailable.');setReport(null);}}finally{if(!controller.signal.aborted)setLoading(false);}}void load();return()=>controller.abort();},[month,revision]);
  return <section className="twilio-account-section" aria-labelledby="twilio-account-heading">
    <div className="admin-section-heading"><div><span className="admin-section-icon"><Landmark size={21} aria-hidden="true"/></span><div><h2 id="twilio-account-heading">Twilio account</h2><p>Actual provider balance and account-wide usage, including recurring charges.</p></div></div><Badge variant="outline">Owner only</Badge></div>
    <div className="admin-review-toolbar"><div><Label htmlFor="twilio-usage-month">Usage month · UTC</Label><Select value={month} disabled={loading} onValueChange={value=>{setMonth(value);setReport(null);setLoading(true);}}><SelectTrigger id="twilio-usage-month"><SelectValue/></SelectTrigger><SelectContent>{months.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div><Button variant="info-soft" disabled={loading} onClick={()=>{setLoading(true);setRevision(value=>value+1);}}><RefreshCw size={16} aria-hidden="true"/>Refresh account</Button></div>
    {error&&<Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    {loading&&!report&&<WorkspaceSkeleton variant="billing" label="Loading Twilio balance and usage" rows={2}/>}
    {report&&<><div className="twilio-account-cards"><Card className="provider-balance-card"><CardHeader><span className="billing-summary-icon"><CreditCard aria-hidden="true"/></span><CardDescription>ACTUAL TWILIO BALANCE</CardDescription><CardTitle>{amount(report.balance?.amount??null,report.balance?.currency??null)}</CardTitle></CardHeader><CardContent><p>Provider funds for the connected Twilio account. Separate from customer calling credit in VeilCall.</p></CardContent></Card><Card><CardHeader><CardDescription>{months.find(item=>item.value===month)?.label.toUpperCase()} USAGE</CardDescription><CardTitle>{amount(report.usage?.total??null,report.usage?.currency??null)}</CardTitle></CardHeader><CardContent><p>Twilio’s reported total for this account and month. Includes phone-number rental and recording storage when charged.</p></CardContent></Card></div>
      {!report.balance&&<Alert><AlertDescription>The balance could not be retrieved. Refresh to retry; usage below may still be available.</AlertDescription></Alert>}
      <Card><CardHeader><CardTitle>What spent your Twilio credit</CardTitle><CardDescription>Provider categories cover activity from all applications using this account. Subcategories already included in a parent category are hidden.</CardDescription></CardHeader><CardContent>{!report.usage?<p role="status">Usage could not be retrieved. Refresh to retry.</p>:!report.usage.categories.length?<p className="billing-empty">No charged categories were reported for this month.</p>:<Table><TableHeader><TableRow><TableHead>Service</TableHead><TableHead>Reported usage</TableHead><TableHead className="text-right">Charge</TableHead></TableRow></TableHeader><TableBody>{report.usage.categories.map(row=><TableRow key={row.category}><TableCell><strong>{row.label}</strong></TableCell><TableCell>{row.quantity} {row.unit}</TableCell><TableCell className="text-right">{amount(row.amount,row.currency)}</TableCell></TableRow>)}</TableBody></Table>}
      <p className="provider-usage-note">The total comes from Twilio’s Total Price record, rather than adding categories that may overlap. Usage can update later and may differ from your final invoice, taxes or adjustments.</p></CardContent></Card>
      <p className="history-footnote">Checked {new Date(report.checkedAt).toLocaleString()}. Refreshes are cached for up to one minute. Number rental continues while you keep a number, and retained recordings can incur storage charges without new calls.</p></>}
  </section>;
}
