"use client";
import {useEffect,useId,useState} from 'react';
import {useUser} from '@clerk/nextjs';
import Link from 'next/link';
import {ArrowDown,ArrowRight,ArrowUp,AudioLines,CalendarCheck2,CalendarClock,CalendarDays,ChartNoAxesColumnIncreasing,Check,Clock3,Phone,PhoneIncoming,PhoneOutgoing,RefreshCw,Users,X,Zap} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,XAxis,YAxis} from 'recharts';
import {ServiceAttention} from '@/components/console/service-attention';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Label} from '@/components/ui/label';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {ChartContainer,ChartTooltip,ChartTooltipContent} from '@/components/ui/chart';
import {WorkspaceSkeleton} from '@/components/console/workspace-skeleton';
import {dashboardRanges,type DashboardRange,type OutreachDashboard} from '@/lib/dashboard-types';
import {followUpsChanged} from '@/lib/reminder-events';
import './dashboard-workspace.css';

export function DashboardWorkspace({configured,admin=false}:{configured:boolean;admin?:boolean}) {
  const {user}=useUser();
  const [range,setRange]=useState<DashboardRange>('today');
  const [data,setData]=useState<OutreachDashboard|null>(null);
  const [loading,setLoading]=useState(configured),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  const [chartMode,setChartMode]=useState('calls');
  const gradientId=useId().replaceAll(':','');
  const hour=data?Number(new Intl.DateTimeFormat('en',{hour:'numeric',hourCycle:'h23',timeZone:data.timezone}).format(new Date(data.generatedAt))):null;
  const greeting=hour===null?'Hello':hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
  useEffect(()=>{
    if (!configured) return;
    const controller=new AbortController();
    async function load() {
      try {
        const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone;
        const response=await fetch(`/api/dashboard?range=${range}&timezone=${encodeURIComponent(timezone)}`,{cache:"no-store",signal:controller.signal});
        const value=await response.json();if (!response.ok) throw new Error(value.error || "Dashboard unavailable.");
        if (!controller.signal.aborted) {setData(value);setError("");}
      } catch(issue) {if (!controller.signal.aborted) {setData(null);setError(issue instanceof Error ? issue.message : "Dashboard unavailable.");}}
      finally {if (!controller.signal.aborted) setLoading(false);}
    }
    void load();return ()=>controller.abort();
  },[configured,range,revision]);
  useEffect(()=>{
    if (!configured) return;
    const refresh=()=>{if(document.visibilityState==="visible")setRevision((value)=>value+1);};
    const timer=setInterval(refresh,60000);window.addEventListener("focus",refresh);
    const otherTab=(event:StorageEvent)=>{if(event.key===followUpsChanged)refresh();};
    window.addEventListener(followUpsChanged,refresh);window.addEventListener("storage",otherTab);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener(followUpsChanged,refresh);window.removeEventListener("storage",otherTab);};
  },[configured]);
  function reload(){setLoading(true);setError("");setRevision((value)=>value+1);}
  const count=(value:number)=>value.toLocaleString();
  const formatDate=(value:string)=>new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:data?.timezone});
  const duration=(seconds:number|null)=>seconds===null?'--':`${Math.floor(seconds/60)}m ${seconds%60}s`;
  const metrics=data?[
    {label:'Total calls',value:count(data.calls),current:data.calls,previous:data.previous.calls,icon:Phone,tone:'green'},
    {label:'Completed',value:count(data.connected),current:data.connected,previous:data.previous.connected,icon:Check,tone:'green'},
    {label:'Failed',value:count(data.failed),current:data.failed,previous:data.previous.failed,icon:X,tone:'red',lowerBetter:true},
    {label:'Interested prospects',value:count(data.interested),current:data.interested,previous:null,icon:Users,tone:'violet'},
    {label:'Avg. duration',value:duration(data.averageDuration),current:data.averageDuration??0,previous:data.previous.averageDuration,icon:Clock3,tone:'blue'},
  ]:[];
  return <div className="dashboard-page dashboard-redesign shell">
    <header className="overview-heading"><svg className="overview-wave" viewBox="0 0 900 180" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id={`${gradientId}-wave`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#6be59a" stopOpacity=".42"/><stop offset="1" stopColor="#d5f8df" stopOpacity=".08"/></linearGradient></defs><path d="M0 175C160 170 230 110 335 45S500 85 575 100 710 10 900 65V180H0Z" fill={`url(#${gradientId}-wave)`}/><path d="M120 180C300 170 390 180 550 90S760 45 900 130V180Z" fill={`url(#${gradientId}-wave)`}/></svg><div><h1>{greeting}{user?.firstName?`, ${user.firstName}`:''} <span className="overview-wave-hello" aria-hidden="true">{"\uD83D\uDC4B"}</span></h1><p>Here&apos;s what&apos;s happening with your calls {range==='today'?'today':'this period'}.</p></div><div className="overview-date-control"><Label htmlFor="dashboard-range" className="sr-only">Activity period</Label><CalendarDays size={17}/><Select disabled={!configured||loading} value={range} onValueChange={value=>{setRange(value as DashboardRange);setData(null);setLoading(true);setError('');}}><SelectTrigger id="dashboard-range"><SelectValue/></SelectTrigger><SelectContent>{dashboardRanges.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select>{data&&range==='today'&&<span>{new Date(data.generatedAt).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric',timeZone:data.timezone})}</span>}<Button variant="ghost" size="icon-sm" aria-label="Refresh dashboard" disabled={!configured||loading} onClick={reload}><RefreshCw size={14} className={loading?'animate-spin':''}/></Button></div></header>
    <p role="status" aria-live="polite" className="sr-only">{loading?'Loading dashboard.':data?'Dashboard updated.':''}</p>
    {!configured&&<Card><CardContent className="overview-unavailable"><h2>Your overview is almost ready.</h2><p>Dashboard storage is not connected. You can continue calling from the dialer.</p><Button asChild><Link href="/console">Open dialer</Link></Button></CardContent></Card>}
    {error&&<div className="review-message" role="alert">{error}<Button variant="outline" size="sm" disabled={loading} onClick={reload}>Retry</Button></div>}
    {configured&&loading&&!data&&<WorkspaceSkeleton variant="dashboard" label="Loading dashboard"/>}
    {data&&<><section className="overview-metrics" aria-label="Call statistics">{metrics.map(metric=>{const change=metric.previous===null?null:metric.previous===0?null:Math.round((metric.current-metric.previous)/metric.previous*100),favorable=change!==null&&(metric.lowerBetter?change<0:change>0);return <Card className="overview-metric" data-tone={metric.tone} key={metric.label}><CardContent><span className="overview-metric-icon"><metric.icon size={25}/></span><div><strong>{metric.value}</strong><h2>{metric.label}</h2></div><div className="overview-metric-comparison">{change!==null?<Badge variant={change===0?'neutral':favorable?'success':'destructive'} title="Compared with the previous calendar period">{change>0?<ArrowUp size={12}/>:change<0?<ArrowDown size={12}/>:null}{change>0?'+':''}{change}%</Badge>:<Badge variant="neutral">{metric.label==='Interested prospects'?'Classified prospects':metric.previous===0&&metric.current>0?'New activity':'No earlier data'}</Badge>}</div></CardContent></Card>;})}</section></>}
    <div id="dashboard-incoming-slot" className="overview-incoming-slot"/>
    {data&&<><div className="overview-main-grid" data-owner={admin}>
      <Card className="overview-activity"><Tabs value={chartMode} onValueChange={setChartMode}><CardHeader><CardTitle><ChartNoAxesColumnIncreasing/>Call activity</CardTitle><TabsList aria-label="Activity chart metric"><TabsTrigger value="calls">Calls</TabsTrigger><TabsTrigger value="completed">Completed</TabsTrigger><TabsTrigger value="failed">Failed</TabsTrigger></TabsList></CardHeader><CardContent><TabsContent value={chartMode}><ChartContainer className="overview-chart" config={{calls:{label:'Calls',color:'#099246'},completed:{label:'Completed',color:'#099246'},failed:{label:'Failed',color:'#e14a56'}}}><BarChart accessibilityLayer data={data.activity} margin={{left:-20,right:5,top:12,bottom:0}}><defs><linearGradient id={`${gradientId}-bar`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={chartMode==='failed'?'#df4354':'#009447'}/><stop offset="1" stopColor={chartMode==='failed'?'#ffd9df':'#9fe9b1'}/></linearGradient></defs><CartesianGrid vertical={false} strokeDasharray="3 3"/><XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} tickMargin={10}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} domain={[0,'auto']}/><ChartTooltip cursor={{fill:'#eaf6ee'}} content={<ChartTooltipContent/>}/><Bar dataKey={chartMode} fill={`url(#${gradientId}-bar)`} radius={[5,5,0,0]} maxBarSize={40} isAnimationActive={false}/></BarChart></ChartContainer></TabsContent>{data.calls===0&&<p className="overview-chart-note">No calls in this period yet. Your activity will appear here after your first call.</p>}</CardContent></Tabs></Card>
      {admin&&<ServiceAttention compact/>}
    </div>
    <div className="overview-bottom-grid">
      <Card className="overview-recent"><CardHeader><CardTitle><Phone/>Recent calls</CardTitle><Button asChild variant="link" size="sm"><Link href="/console/history">View all<ArrowRight size={14}/></Link></Button></CardHeader><CardContent>{data.recent.length===0?<div className="overview-empty"><Phone size={30}/><h3>No calls in this period.</h3><p>Open the dialer to start a conversation.</p><Button asChild variant="outline"><Link href="/console">Open dialer</Link></Button></div>:<ul>{data.recent.slice(0,3).map(call=><li key={call.callSid}><Link href={`/console/history?call=${call.callSid}`} className="overview-recent-call"><span className={`overview-peer ${call.name?'overview-peer-named':''}`}>{call.name?call.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join(''):call.direction==='inbound'?<PhoneIncoming size={22}/>:<PhoneOutgoing size={22}/>}</span><span className="overview-recent-identity"><strong>{call.name||call.phone||'Unknown caller'}</strong><span>{call.direction==='inbound'?'Incoming':'Outgoing'}<span aria-hidden="true"> / </span><span data-status={call.status}>{call.status.replaceAll('-',' ')}</span></span></span><span className="overview-recent-time"><time dateTime={call.startedAt} title={formatDate(call.startedAt)}>{new Date(call.startedAt).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',timeZone:data.timezone})}</time><span><Clock3 size={12}/>{Math.floor(call.duration/60)}:{String(call.duration%60).padStart(2,'0')}</span></span><ArrowRight size={13}/></Link></li>)}</ul>}</CardContent></Card>
      <Card className="overview-callbacks"><CardHeader><CardTitle><CalendarClock/>Callbacks due today</CardTitle><Button asChild variant="link" size="sm"><Link href="/console/followups">View all<ArrowRight size={14}/></Link></Button></CardHeader><CardContent>{data.callbacks.length===0?<div className="overview-empty"><CalendarCheck2 size={50}/><h3>You&apos;re all clear for today!</h3><p>No open callbacks are due today or overdue.</p><Button asChild variant="outline"><Link href="/console/history">Set a callback<ArrowRight size={14}/></Link></Button></div>:<ul className="overview-callback-list">{data.callbacks.slice(0,3).map(item=><li key={item.callSid}><div><strong>{item.name||item.phone}</strong><span>{formatDate(item.callbackAt)}</span><Badge variant={Date.parse(item.callbackAt)<Date.parse(data.generatedAt)?'warning':'info'}>{Date.parse(item.callbackAt)<Date.parse(data.generatedAt)?'Overdue':'Today'}</Badge>{item.note&&<p title={item.note}>{item.note}</p>}</div><Button asChild variant="outline" size="icon-sm"><Link href={`/console?callback=${item.callSid}`} aria-label={`Open callback to ${item.name||item.phone}`}><Phone size={15}/></Link></Button></li>)}</ul>}</CardContent></Card>
      <Card className="overview-quick-actions"><CardHeader><CardTitle><Zap/>Quick actions</CardTitle></CardHeader><CardContent>{[{label:'Open dialer',detail:'Make outgoing calls',href:'/console',icon:Phone,tone:'green'},{label:'Manage contacts',detail:'Add or update contacts',href:'/console/contacts',icon:Users,tone:'violet'},{label:'Review recordings',detail:'Listen and take notes',href:'/console/history',icon:AudioLines,tone:'blue'},{label:'Manage follow-ups',detail:'View and schedule callbacks',href:'/console/followups',icon:CalendarClock,tone:'amber'}].map(action=><Button asChild variant="ghost" key={action.href} data-tone={action.tone}><Link href={action.href}><span><action.icon size={22}/></span><span><strong>{action.label}</strong><small>{action.detail}</small></span></Link></Button>)}</CardContent></Card>
    </div><p className="overview-footnote">Activity uses {data.timezone} calendar days; changes compare with the previous calendar period. Failed calls include busy, unanswered and canceled attempts. Callback reminders include overdue calls across all dates. Updated {new Date(data.generatedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZone:data.timezone})}.</p></>}
  </div>;
}
