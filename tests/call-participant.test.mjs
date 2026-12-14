import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const countries=loadModule('../src/lib/calling-countries.ts');
const peer=loadModule('../src/lib/call-participant.ts',{'@/lib/calling-countries':countries});
const own='+442079460123',caller='+61412345678';

test('inbound callbacks use the caller and infer country even for historical blank-country records',()=>{
  const call={direction:'inbound',from:caller,to:own,country:''};
  assert.equal(peer.callParticipant(call),caller);
  assert.deepEqual(peer.callbackTarget(call),{phone:caller,country:'AU'});
});
test('outbound and pre-direction records still call the recipient',()=>{
  for(const direction of [undefined,'outbound'])assert.deepEqual(peer.callbackTarget({direction,from:own,to:caller}),{phone:caller,country:'AU'});
});
test('private, malformed and unsupported callers cannot become callback targets',()=>{
  for(const from of ['anonymous','private','+256750242627','+442079460123 ext. 2','123',''])assert.equal(peer.callbackTarget({direction:'inbound',from,to:own}),null);
});
