import type {ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
import {Empty,EmptyContent,EmptyDescription,EmptyHeader,EmptyMedia,EmptyTitle} from '@/components/ui/empty';
import {Skeleton} from '@/components/ui/skeleton';
export function AgentEmpty({icon:Icon,title,children,action}:{icon:LucideIcon;title:string;children:ReactNode;action?:ReactNode}){
  return <Empty className="agents-empty"><EmptyHeader><EmptyMedia variant="icon"><Icon aria-hidden="true"/></EmptyMedia><EmptyTitle role="heading" aria-level={4}>{title}</EmptyTitle><EmptyDescription>{children}</EmptyDescription></EmptyHeader>{action&&<EmptyContent>{action}</EmptyContent>}</Empty>;
}
export function AgentRowsLoading({label}:{label:string}){
  return <div role="status" className="agents-rows"><span className="sr-only">{label}</span>{[0,1,2].map(item=><Skeleton key={item} className="h-[72px] rounded-2xl"/>)}</div>;
}
