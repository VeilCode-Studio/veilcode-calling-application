import {upgradeWebSocket} from '@vercel/functions';
import {verifiedAgentSocket} from '@/lib/agent-calls';
import {listDemos,openAgentCall,saveAgentTranscript} from '@/lib/agent-store';
import {agentReply} from '@/lib/agent-brain';
import {agentActions} from '@/lib/agent-actions';
import {createAgentSession} from '@/lib/agent-session';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=800;
export async function GET(request:Request){
  if(!verifiedAgentSocket(request.headers.get('x-twilio-signature')))return new Response('Invalid signature',{status:403});
  return upgradeWebSocket(socket=>{
    const session=createAgentSession({
      send:message=>{if(socket.readyState===socket.OPEN)socket.send(JSON.stringify(message));},
      close:(code,reason)=>socket.close(code,reason),
      open:async(callSid,token)=>{const call=await openAgentCall(callSid,token);
        if(!call)return null;
        // The call matters more than the demonstrations, so it goes ahead without them.
        const demos=await listDemos(call.operatorId,call.agentId).catch(()=>{console.error('AI demos could not be loaded.');return [];});
        return {config:call.config,run:agentActions({...call,callSid}),
          demos:demos.map(({id,config})=>({config,run:agentActions({operatorId:call.operatorId,agentId:id,callSid,callerPhone:call.callerPhone,config,demo:true})}))};
      },
      save:saveAgentTranscript,reply:agentReply,
    });
    socket.on('message',data=>{void session.receive(data.toString());});
    socket.on('close',()=>{void session.closed();});
    socket.on('error',()=>{void session.closed();});
  },{maxPayload:64*1024});
}
