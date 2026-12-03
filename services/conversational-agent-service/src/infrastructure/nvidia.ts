import {z} from '@parklink/contracts';
import {IntentSchema,type IntentProvider,type IntentContext} from '../domain/intent';
import {LINK_PERSONALITY} from '../domain/personality';

const NvidiaResponseSchema=z.object({choices:z.array(z.object({message:z.object({content:z.unknown()}).passthrough()}).passthrough()).min(1)}).passthrough();

function textContent(value:unknown):string{
 if(typeof value==='string')return value;
 if(Array.isArray(value))return value.map(part=>typeof part==='object'&&part!==null&&'text' in part?String(part.text):'').join('');
 throw new Error('NVIDIA returned an unsupported message format');
}

function parseIntent(content:string){
 const cleaned=content.trim().replace(/^```json\s*/i,'').replace(/\s*```$/,'');
 return IntentSchema.parse(JSON.parse(cleaned));
}

export class NvidiaIntentProvider implements IntentProvider{
 readonly name='nvidia-nemotron';
 private get apiKey(){const key=process.env.NVIDIA_API_KEY;if(!key)throw new Error('NVIDIA_API_KEY is not configured');return key;}
 private get endpoint(){return process.env.NVIDIA_API_URL??'https://integrate.api.nvidia.com/v1/chat/completions';}
 private get model(){return process.env.NVIDIA_MODEL??'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning';}
 configured(){return Boolean(process.env.NVIDIA_API_KEY)&&process.env.LINK_INFERENCE_ENABLED==='true';}
 async health(){return this.configured();}
 async interpret(text:string,context:IntentContext){
  if(process.env.LINK_INFERENCE_ENABLED!=='true')throw new Error('LINK inference has not been enabled');
  // Este POST envía a Nemotron el esquema de intención, el mensaje y hasta seis turnos de contexto.
  // La clave se toma del entorno del servidor.
  const response=await fetch(this.endpoint,{method:'POST',headers:{authorization:`Bearer ${this.apiKey}`,accept:'application/json','content-type':'application/json'},body:JSON.stringify({
    model:this.model,max_tokens:1024,stream:false,temperature:0.2,chat_template_kwargs:{enable_thinking:false},
   messages:[
    {role:'system',content:`${LINK_PERSONALITY}\n\nIntent JSON Schema:\n${JSON.stringify(z.toJSONSchema(IntentSchema))}`},
    {role:'user',content:[{type:'text',text:JSON.stringify({context:{...context,history:context.history.slice(-6)},message:text})}]}
   ]
  }),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error(`NVIDIA inference failed with HTTP ${response.status}`);
  const body=NvidiaResponseSchema.parse(await response.json());
  // Validamos el JSON del modelo antes de devolver la intención al harness.
  return parseIntent(textContent(body.choices[0]!.message.content));
 }
}
