import type {ReactNode} from 'react';
import {Card,CardContent} from '@/components/ui/card';
import './workspace-metric.css';
export function WorkspaceMetric({label,value,icon,footer,tone='green',highlight=false}:{label:string;value:ReactNode;icon:ReactNode;footer:ReactNode;tone?:string;highlight?:boolean}){
  return <Card className="workspace-metric-card" data-tone={tone} data-highlight={highlight}><CardContent><div className="workspace-metric-heading"><h2>{label}</h2><span className="workspace-metric-icon" aria-hidden="true">{icon}</span></div><strong className="workspace-metric-value" data-long={typeof value==='string'&&value.length>8}>{value}</strong><div className="workspace-metric-footer">{footer}</div></CardContent></Card>;
}
