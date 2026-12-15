"use client";
import type {ReactNode} from 'react';
import {Search} from 'lucide-react';
import {Card,CardContent} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
export function AdminMetrics({items}:{items:{label:string;value:number|string;icon:ReactNode;tone?:string}[]}){return <section className="admin-metrics" aria-label="Overview">{items.map(item=><Card key={item.label} data-tone={item.tone||'green'}><CardContent><span className="admin-metric-icon">{item.icon}</span><div><h2>{item.label}</h2><strong>{item.value}</strong></div></CardContent></Card>)}</section>;}
export function AdminSearch({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}){return <div className="admin-search"><Search size={19} aria-hidden="true"/><Input aria-label={label} placeholder={label} value={value} onChange={event=>onChange(event.target.value)}/></div>;}
export function AdminIdentity({name,detail}:{name:string;detail:string}){return <div className="admin-identity"><span className="admin-avatar">{name.split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()}</span><div><strong>{name}</strong><span>{detail}</span></div></div>;}
