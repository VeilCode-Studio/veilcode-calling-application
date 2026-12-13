import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
function fixture(flags){let query;const service=loadModule('../src/lib/checkout-readiness.ts',{'server-only':{},'@/lib/review-db':{reviewDatabase:()=>({query:async(sql,params)=>{query={sql,params};return {rows:flags?[flags]:[]};}})}});return {...service,query:()=>query};}
const complete={offer:true,approved:true,number:true,policies:true,service:true};
test('checkout readiness identifies owner access without customer and assigned-number records',async()=>{
 const f=fixture({...complete,approved:false,number:false}),report=await f.checkoutReadiness('owner','offer',false);
 assert.equal(report.eligible,false);assert.deepEqual(report.checks.filter(c=>!c.ready).map(c=>c.key),['account','number']);assert.deepEqual(f.query().params.slice(0,2),['owner','offer']);
});
test('readiness requires every prerequisite, including unpaused billing',async()=>{
 assert.equal((await fixture(complete).checkoutReadiness('user','offer',false)).eligible,true);
 for(const key of Object.keys(complete)){const report=await fixture({...complete,[key]:false}).checkoutReadiness('user','offer',false);assert.equal(report.eligible,false,key);}
 const blocked=await fixture(complete).checkoutReadiness('user','offer',true);assert.equal(blocked.eligible,false);assert.equal(blocked.checks.find(c=>c.key==='billing').ready,false);
});
test('missing readiness data fails closed and cannot mark approvals complete',async()=>{
 const report=await fixture(null).checkoutReadiness('user',null,false);assert.equal(report.eligible,false);assert.equal(report.checks.find(c=>c.key==='account').ready,false);assert.equal(report.checks.find(c=>c.key==='number').ready,false);
});
