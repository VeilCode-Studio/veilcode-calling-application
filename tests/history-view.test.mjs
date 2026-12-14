import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const views=loadModule('../src/lib/history-view.ts');
const validation=loadModule('../src/lib/review-validation.ts');
const json=(data,status=200)=>Response.json(data,{status});

test('missed history includes unanswered incoming calls, never outgoing failures or active calls',()=>{
  for(const status of ['no-answer','busy','canceled','failed'])assert.equal(views.missedIncomingCall({direction:'inbound',status}),true);
  for(const status of ['completed','ringing','in-progress'])assert.equal(views.missedIncomingCall({direction:'inbound',status}),false);
  assert.equal(views.missedIncomingCall({direction:'outbound',status:'no-answer'}),false);
  for(const value of ['',null,'unknown',"missed' OR true;--"])assert.equal(views.isHistoryView(value),false);
});
test('history filters authenticate, reject invalid input and pass the exact operator and view to storage',async()=>{
  let reads=0;
  function route(operator){return loadModule('../src/app/api/voice/history/route.ts',{
    '@/lib/review-auth':{reviewOperator:async()=>operator},'@/lib/history-view':views,
    '@/lib/review-validation':validation,'@/lib/voice-responses':{voiceJson:json},
    '@/lib/review-store':{listReviews:async(user,cursor,view)=>{reads++;assert.equal(user,'fixture');assert.equal(cursor,undefined);assert.equal(view,'missed');return {items:[],nextCursor:null};}},
  });}
  for(const status of [401,403])assert.equal((await route(json({},status)).GET(new Request('https://app.test/api/voice/history?view=missed'))).status,status);
  const allowed=route({userId:'fixture'});
  for(const suffix of ['?view=invalid','?view=missed&cursor=invalid'])assert.equal((await allowed.GET(new Request('https://app.test/api/voice/history'+suffix))).status,400);
  assert.equal(reads,0);
  assert.equal((await allowed.GET(new Request('https://app.test/api/voice/history?view=missed'))).status,200);assert.equal(reads,1);
});
