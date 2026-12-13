export type DataRequestStatus='requested'|'processing'|'completed'|'declined'|'withdrawn';
export interface DataRequest {id:string;operatorId:string;businessName?:string|null;kind:'export'|'deletion';detail:string;status:DataRequestStatus;revision:number;reviewNote:string;completionReference:string;createdAt:string;updatedAt:string}
export interface DataRequestPage {items:DataRequest[];nextCursor:string|null}
export const dataRequestLabels:Record<DataRequestStatus,string>={requested:'Awaiting review',processing:'In progress',completed:'Completed',declined:'Unable to fulfil',withdrawn:'Withdrawn'};
export function dataRequestTransition(before:DataRequestStatus,after:DataRequestStatus,owner:boolean):boolean {
 return owner?(before==='requested'&&['processing','declined'].includes(after))||(before==='processing'&&['completed','declined'].includes(after)):before==='requested'&&after==='withdrawn';
}
