import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {IntentSchema,ChatInputSchema,directIntent} from '../services/conversational-agent-service/src/domain/intent';
import {NvidiaIntentProvider} from '../services/conversational-agent-service/src/infrastructure/nvidia';

test('direct command recovery produces schema-valid map searches and proposals',()=>{
 for(const message of ['busca el espacio mas cercano','Busca el más barato','reserva el lugar mas cercano y barato','Reserva este estacionamiento']){
  const intent=directIntent(message);
  assert.ok(intent,message);
  assert.equal(IntentSchema.safeParse(intent).success,true);
  assert.equal(intent.action,message.toLowerCase().startsWith('reserva')?'reserve':'search');
 }
 assert.equal(directIntent('Busca el más barato')?.sort,'cheapest');
});
test('direct command recovery never drops locations, prices, conditions or negation',()=>{
 for(const message of ['No reserves el lugar más cercano','Busca el más cercano en Miraflores','Busca el más barato por menos de 5 soles','Si hay espacio reserva','Cancela mi reserva','Qué es un estacionamiento','hola']){
  assert.equal(directIntent(message),undefined,message);
 }
});

test('intent schema rejects computer tools and client-provided financial outcomes',()=>{
 assert.equal(IntentSchema.safeParse({action:'bash',command:'delete files'}).success,false);
 const p={action:'search',sort:'cheapest',text:'',start:null,end:null,reservationId:null,maxRate:null,reply:'Buscaré opciones.'};
 assert.equal(IntentSchema.safeParse({...p,paymentApproved:true}).success,false);
 assert.equal(ChatInputSchema.safeParse({requestId:randomUUID(),message:'Busca',latitude:100,longitude:0}).success,false);
});
test('NVIDIA Nemotron receives a closed intent prompt and returns a validated intent',async()=>{
 const previous={url:process.env.NVIDIA_API_URL,key:process.env.NVIDIA_API_KEY,enabled:process.env.LINK_INFERENCE_ENABLED};
 const output={action:'search',sort:'nearest',text:'',start:null,end:null,reservationId:null,maxRate:null,maxDistance:null,alternative:false,reply:'Buscaré espacios.'};
 const server=createServer(async(req,res)=>{
   let raw='';for await(const part of req)raw+=part;const body=JSON.parse(raw);res.setHeader('content-type','application/json');
   assert.equal(body.chat_template_kwargs.enable_thinking,false);
  assert.equal(req.headers.authorization,'Bearer nvidia-test-key');assert.equal(body.model,'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');assert.equal(body.stream,false);assert.equal(body.messages[0].role,'system');assert.match(body.messages[0].content,/no tools/);assert.match(body.messages[0].content,/Intent JSON Schema/);assert.equal(body.messages[1].content[0].type,'text');
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}]}));
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();assert.ok(address&&typeof address!=='string');
 process.env.NVIDIA_API_URL=`http://127.0.0.1:${address.port}/v1/chat/completions`;process.env.NVIDIA_API_KEY='nvidia-test-key';process.env.LINK_INFERENCE_ENABLED='true';
 try{assert.deepEqual(await new NvidiaIntentProvider().interpret('Busca',{now:new Date().toISOString(),history:[],memory:{}}),output);}
 finally{for(const[key,value]of Object.entries({NVIDIA_API_URL:previous.url,NVIDIA_API_KEY:previous.key,LINK_INFERENCE_ENABLED:previous.enabled})){if(value===undefined)delete process.env[key];else process.env[key]=value;}await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
test('NVIDIA provider rejects malformed model output and never enables actions itself',async()=>{
 const previous={url:process.env.NVIDIA_API_URL,key:process.env.NVIDIA_API_KEY,enabled:process.env.LINK_INFERENCE_ENABLED};
 const server=createServer(async(req,res)=>{
  res.setHeader('content-type','application/json');
  assert.equal(req.method,'POST');res.end(JSON.stringify({choices:[{message:{content:'not-json'}}]}));
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const address=server.address();assert.ok(address&&typeof address!=='string');
 process.env.NVIDIA_API_URL=`http://127.0.0.1:${address.port}`;process.env.NVIDIA_API_KEY='nvidia-test-key';process.env.LINK_INFERENCE_ENABLED='true';
 try{
   const provider=new NvidiaIntentProvider();assert.equal(provider.name,'nvidia-nemotron');assert.ok(provider.configured());
   await assert.rejects(()=>provider.interpret('Busca el más barato',{now:new Date().toISOString(),history:[],memory:{}}),SyntaxError);
 }finally{
   for(const[key,value]of Object.entries({NVIDIA_API_URL:previous.url,NVIDIA_API_KEY:previous.key,LINK_INFERENCE_ENABLED:previous.enabled})){if(value===undefined)delete process.env[key];else process.env[key]=value;}
   await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
});
