import {Card,CardContent} from '@/components/ui/card';
import {ClipboardList,Clock3,CheckCircle2} from 'lucide-react';
export function ReviewMetrics({items}:{items:{label:string;count:number;detail:string}[]}){
  const icons=[ClipboardList,Clock3,CheckCircle2];
  return <div className="review-summary-grid">{items.map((item,index)=>{const Icon=icons[index%icons.length];return <Card key={item.label} className="review-summary-card" data-tone={index}><CardContent><span className="review-summary-icon"><Icon size={21} aria-hidden="true"/></span><div><p>{item.label}</p><strong>{item.count}</strong><span>{item.detail}</span></div></CardContent></Card>;})}</div>;
}
