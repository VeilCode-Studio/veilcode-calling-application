'use client';
import {useState} from 'react';
import Link from 'next/link';
import {AlertTriangle,CheckCircle2,Clock3,ExternalLink,RefreshCw,ShieldCheck} from 'lucide-react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Accordion,AccordionItem,AccordionTrigger,AccordionContent} from '@/components/ui/accordion';
import type {BillingSummary} from '@/lib/billing-types';

export interface BillingActionIssue {message:string;status:number;kind:'subscription'|'topup'|'portal';preflight?:boolean}
export function BillingActionDialog({issue,summary,onClose,onRefresh}:{issue:BillingActionIssue|null;summary:BillingSummary|null;onClose:()=>void;onRefresh:()=>Promise<void>}){
  const [refreshing,setRefreshing]=useState(false),[refreshError,setRefreshError]=useState('');
  const checks=summary?.checkoutReadiness?.checks??[],missing=checks.filter(check=>!check.ready),setup=issue?.kind!=='portal'&&missing.length>0;
  const owner=summary?.legacy&&summary.mode==='live'&&issue?.kind!=='portal';
  const nowReady=issue?.preflight&&summary?.checkoutReadiness?.eligible;
  function close(){setRefreshError('');onClose();}
  function action(key:string):{href:string;label:string}|null{
    if(key==='account')return summary?.admin?{href:'/console/customers',label:'Review customer access'}:{href:'/onboarding',label:'Review account setup'};
    if(key==='number')return {href:'/console/numbers',label:'Review number setup'};
    if(key==='policies'||key==='service')return {href:'/console/billing#service-agreement-title',label:'Review service agreement'};
    if(key==='offer'&&summary?.admin)return {href:'/console/billing#pilot-setup',label:'Review published offer'};
    if(key==='billing')return {href:'mailto:support@veilcode.studio',label:'Contact support'};
    return null;
  }
  return <Dialog open={!!issue} onOpenChange={open=>{if(!open)close();}}><DialogContent className="billing-action-dialog" onPointerDownOutside={event=>event.preventDefault()}>
    <DialogHeader><span className="billing-issue-icon">{nowReady?<CheckCircle2 size={26} aria-hidden="true"/>:<AlertTriangle size={26} aria-hidden="true"/>}</span><Badge variant={nowReady?'secondary':'warning'}>{nowReady?'Requirements complete':setup?'Setup required':'Action needs attention'}</Badge><DialogTitle>{nowReady?'Your account is ready for checkout':setup?'Complete setup before checkout':issue?.kind==='portal'?'Billing portal could not open':'Checkout could not open'}</DialogTitle><DialogDescription>{nowReady?'Close this popup and start your payment again when you are ready.':setup?`${missing.length} payment requirement${missing.length===1?' is':'s are'} still outstanding.`:'Review the message below before trying again.'}</DialogDescription></DialogHeader>
    <div className="billing-issue-body">
      {owner&&<div className="billing-owner-explanation"><ShieldCheck size={21} aria-hidden="true"/><div><strong>Your owner calling access is already active</strong><p>You do not need a subscription for owner pilot access. Use the isolated billing test deployment to experiment with checkout. Paying customers must complete account approval, number assignment and the service agreement.</p></div></div>}
      {issue?.preflight?<p className="billing-checkout-not-started">Stripe checkout has not been opened.</p>:<div className="billing-issue-message" role="alert">{issue?.message}</div>}
      {setup&&<ol className="billing-readiness-list" aria-label="Payment requirements">{[...checks].sort((a,b)=>Number(a.ready)-Number(b.ready)).map(check=>{const next=action(check.key);return <li key={check.key} data-ready={check.ready}>{check.ready?<CheckCircle2 size={19} aria-hidden="true"/>:<Clock3 size={19} aria-hidden="true"/>}<div><div className="billing-readiness-heading"><strong>{check.label}</strong><Badge variant={check.ready?'secondary':'warning'}>{check.ready?'Complete':'Needs attention'}</Badge></div>{!check.ready&&<><p>{check.detail}</p>{next&&<Link href={next.href} onClick={close}>{next.label}<ExternalLink size={12} aria-hidden="true"/></Link>}</>}</div></li>;})}</ol>}
      {owner&&<Accordion type="single" collapsible className="billing-test-guidance"><AccordionItem value="testing"><AccordionTrigger>How to test subscriptions as the owner</AccordionTrigger><AccordionContent><ol><li>Use the isolated billing test deployment with its development sign-in.</li><li>Choose Start test subscription and use Stripe test payment details.</li><li>The current billing sandbox is restricted to the owner. Review customer onboarding separately before offering paid access.</li></ol><p>This production page uses live billing. Once its requirements are met, starting checkout here can lead to a real recurring subscription. Use the test deployment for experiments.</p><a href="https://docs.stripe.com/testing" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Stripe test-payment instructions</a></AccordionContent></AccordionItem></Accordion>}
      {!setup&&!nowReady&&<p className="billing-issue-next-step">{issue?.status===401?'Your session may have expired. Sign in again, then return to Billing & credit.':issue?.status===409?'Refresh billing to check the latest account state. If the same message remains, follow its instruction or contact support.':'Refresh billing before retrying. If the problem continues, contact support@veilcode.studio with the message shown above.'}</p>}
      {refreshError&&<p role="alert" className="number-error">{refreshError}</p>}
    </div>
    <DialogFooter><Button variant="outline" onClick={()=>{setRefreshError('');onClose();}}>Close</Button><Button variant="info" disabled={refreshing} onClick={async()=>{setRefreshing(true);setRefreshError('');try{await onRefresh();}catch{setRefreshError('Billing could not be refreshed. The message above has been kept. Try again or contact support.');}finally{setRefreshing(false);}}}><RefreshCw size={16} aria-hidden="true"/>{refreshing?'Refreshing...':'Refresh billing'}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
