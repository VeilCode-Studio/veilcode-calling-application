import type {DataRequestStatus} from '@/lib/data-request-types';
export function dataRequestUpdate(value:unknown,owner=false):{id:string;revision:number;status:DataRequestStatus;note:string;reference:string;completedConfirmed:boolean}|null {
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const data=value as Record<string,unknown>;
 if(Object.keys(data).some(key=>!['id','revision','status','note','reference','completedConfirmed'].includes(key))||typeof data.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id)||!Number.isSafeInteger(data.revision)||Number(data.revision)<1||typeof data.status!=='string'||!(owner?['processing','completed','declined']:['withdrawn']).includes(data.status)||typeof data.note!=='string'||data.note.length>1200||typeof data.reference!=='string'||data.reference.length>300||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(data.note+data.reference))return null;
 if(owner&&(!data.note.trim()||(data.status==='completed'&&(!data.reference.trim()||data.completedConfirmed!==true))))return null;
 if(!owner&&(data.note!==''||data.reference!==''||data.completedConfirmed===true))return null;
 return {id:data.id,revision:Number(data.revision),status:data.status as DataRequestStatus,note:data.note.trim(),reference:data.reference.trim(),completedConfirmed:data.completedConfirmed===true};
}
