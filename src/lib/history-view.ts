export const historyViews=[
  {value:'all',label:'All conversations'},
  {value:'missed',label:'Missed incoming calls'},
  {value:'inbound',label:'Incoming calls'},
  {value:'outbound',label:'Outgoing calls'},
] as const;
export type HistoryView=typeof historyViews[number]['value'];
export function isHistoryView(value:unknown):value is HistoryView {
  return historyViews.some(view=>view.value===value);
}
export function missedIncomingCall(call:{direction?:string;status:string}) {
  return call.direction==='inbound'&&['no-answer','busy','canceled','failed'].includes(call.status);
}
export function historyViewSql(view:HistoryView) {
  if(view==='missed')return "AND c.direction='inbound' AND c.status IN ('no-answer','busy','canceled','failed')";
  if(view==='inbound')return "AND c.direction='inbound'";
  if(view==='outbound')return "AND c.direction='outbound'";
  return '';
}
