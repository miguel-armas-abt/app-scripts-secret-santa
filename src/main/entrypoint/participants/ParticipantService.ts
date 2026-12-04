import {Event,AVATARS,clean,requireThat} from '../../commons/Model';
function generatePin(e:Event){
    const used=new Set(e.participants.map(x=>x.pin));
    const candidates=Array.from({length:1000},(_,i)=>String(i).padStart(3,'0'));
    // Random selection without replacement, including codes beginning with zero.
    while(candidates.length){
        const i=Math.floor(Math.random()*candidates.length),pin=candidates[i];
        candidates[i]=candidates[candidates.length-1];candidates.pop();
        if(!used.has(pin))return pin;
    }
    throw new Error('No quedan códigos secretos disponibles.');
}
export function register(e:Event,p:any){requireThat(e.enabled&&e.status==='OPEN','Las inscripciones están cerradas.');const name=clean(p.name,60);requireThat(name&&AVATARS.includes(p.avatar),'Completa tu nombre y elige un avatar.');requireThat(!e.participants.some(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase()),'Ese nombre ya está inscrito.');requireThat(e.participants.length<100,'La sala alcanzó su capacidad.');requireThat(Array.isArray(p.answers)&&p.answers.length===4,'Completa las preguntas.');const answers=p.answers.map((a:unknown)=>clean(a,1500));requireThat(answers.every(Boolean),'Responde las cuatro preguntas.');const pin=generatePin(e);e.participants.push({id:Utilities.getUuid(),name,avatar:p.avatar,pin,answers,excludes:[]});return {pin};}
export function edit(e:Event,p:any){requireThat(['OPEN','LOCKED'].includes(e.status),'Ya no se pueden modificar participantes.');const x=e.participants.find(x=>x.id===p.participant);requireThat(x,'Participante no encontrado.');if(p.action==='remove'){e.participants=e.participants.filter(y=>y.id!==x.id);e.participants.forEach(y=>y.excludes=y.excludes.filter(id=>id!==x.id));}else{requireThat(Array.isArray(p.excludes)&&p.excludes.every((id:unknown)=>id!==x.id&&e.participants.some(y=>y.id===id)),'Exclusiones inválidas.');x.excludes=[...new Set<string>(p.excludes)];}}
export function reveal(e:Event,p:any){requireThat(e.enabled&&e.status==='DRAWN','El sorteo no está disponible.');requireThat(/^\d{3}$/.test(String(p.pin)),'Introduce tu código de tres dígitos.');const cache=CacheService.getScriptCache();const k='attempts:'+e.id;const count=Number(cache.get(k)||0);requireThat(count<15,'Demasiados intentos. Intenta en 10 minutos.');const pin=String(p.pin);const x=e.participants.find(x=>x.pin===pin);if(!x){cache.put(k,String(count+1),600);throw new Error('No encontramos ese código.');}const target=e.participants.find(y=>y.id===x.recipient);requireThat(target,'No encontramos tu amigo secreto.');return {name:target.name,avatar:target.avatar,answers:target.answers};}
