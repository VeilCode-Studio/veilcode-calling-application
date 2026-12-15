"use client";
import {useEffect,useState} from 'react';
import {Bar,BarChart,CartesianGrid,XAxis} from 'recharts';
import {ChartContainer,ChartTooltip,ChartTooltipContent} from '@/components/ui/chart';
import type {OutreachDashboard} from '@/lib/dashboard-types';
export function useAccountUsage(enabled=true){
 const [data,setData]=useState<OutreachDashboard|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 useEffect(()=>{if(!enabled)return;const controller=new AbortController();async function load(){try{const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone,response=await fetch(`/api/dashboard?range=30d&timezone=${encodeURIComponent(timezone)}`,{cache:'no-store',signal:controller.signal}),value=await response.json();if(!response.ok)throw Error(value.error||'Usage could not be loaded.');if(!controller.signal.aborted){setData(value);setError('');}}catch(issue){if(!controller.signal.aborted)setError(issue instanceof Error?issue.message:'Usage is unavailable.');}finally{if(!controller.signal.aborted)setLoading(false);}}void load();return()=>controller.abort();},[enabled,revision]);
 return {data,error,loading:enabled&&loading,refresh:()=>{setLoading(true);setRevision(value=>value+1);}};
}
export function AccountUsageChart({data}:{data:OutreachDashboard}){
 return <ChartContainer className="account-usage-chart" config={{calls:{label:'Calls',color:'#79aafb'}}}><BarChart accessibilityLayer data={data.activity} margin={{left:0,right:0,top:8,bottom:0}}><CartesianGrid vertical={false} horizontal={false}/><XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={30} tickMargin={8}/><ChartTooltip content={<ChartTooltipContent/>}/><Bar dataKey="calls" fill="var(--color-calls)" radius={[3,3,0,0]} isAnimationActive={false} maxBarSize={16}/></BarChart></ChartContainer>;
}
export function downloadAccountUsage(data:OutreachDashboard){
 const lines=['Period,Timezone,Calls,Completed,Failed',...data.activity.map(row=>[row.label,data.timezone,Number(row.calls),Number(row.completed),Number(row.failed)].map(value=>`"${String(value).replaceAll('"','""')}"`).join(','))];
 const blob=new Blob([lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download='veilcall-usage-30-days.csv';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
