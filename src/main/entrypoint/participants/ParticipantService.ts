import {Event,AVATARS,clean,requireThat,questionsForEvent,photoQuestionForEvent,sameFormVersion} from '../../commons/Model';
import {savePhoto,trashPhotos,loadPhoto} from '../../commons/StoreRepository';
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
export function register(e:Event,p:any){requireThat(e.enabled&&e.status==='OPEN'&&!e.registrationPaused,'Las inscripciones están cerradas.');const name=clean(p.name,60);requireThat(name&&AVATARS.includes(p.avatar),'Completa tu nombre y elige un avatar.');requireThat(!e.participants.some(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase()),'Ese nombre ya está inscrito.');requireThat(e.participants.length<100,'La sala alcanzó su capacidad.');const questions=questionsForEvent(e);requireThat(sameFormVersion(p.questionVersion,questions),'El formulario cambió. Cierra y vuelve a abrir la inscripción.');requireThat(Array.isArray(p.answers)&&p.answers.length===questions.length&&p.answers.every((a:unknown)=>typeof a==='string'),'Completa las preguntas.');const answers=p.answers.map((a:unknown)=>clean(a,1500));requireThat(answers.every(Boolean),'Responde todas las preguntas.');const pin=generatePin(e),id=Utilities.getUuid();requireThat(p.childhoodPhoto==null||typeof p.childhoodPhoto==='string','Foto no válida.');const photoQuestion=photoQuestionForEvent(e);const d=e.detective;const sharing=d?.enabled?{clue:d.clue,story:d.story,photos:d.photos}:null;requireThat(sameFormVersion(p.detectiveVersion,sharing)||p.detectiveVersion===undefined&&!sharing,'Cambió el uso de tus pistas. Vuelve a abrir el formulario.');requireThat(p.photoVersion===undefined||sameFormVersion(p.photoVersion,photoQuestion),'La pregunta de foto cambió. Vuelve a abrir el formulario.');requireThat(!p.childhoodPhoto||photoQuestion.enabled,'La pregunta de foto está deshabilitada.');requireThat(!photoQuestion.enabled||!photoQuestion.required||!!p.childhoodPhoto?.trim(),'Adjunta la fotografía solicitada para completar tu inscripción.');const childhoodPhoto=p.childhoodPhoto?savePhoto(p.childhoodPhoto):undefined;e.questions=questions;e.participants.push({id,name,avatar:p.avatar,pin,answers,excludes:[],...(childhoodPhoto?{childhoodPhoto}:{})});return {pin};}
export function edit(e:Event,p:any){requireThat(e.status==='OPEN','Ya no se pueden modificar participantes.');const x=e.participants.find(x=>x.id===p.participant);requireThat(x,'Participante no encontrado.');if(p.action==='remove'){if(x.childhoodPhoto)trashPhotos([x.childhoodPhoto]);e.participants=e.participants.filter(y=>y.id!==x.id);e.participants.forEach(y=>y.excludes=y.excludes.filter(id=>id!==x.id));}else{requireThat(Array.isArray(p.excludes)&&p.excludes.every((id:unknown)=>id!==x.id&&e.participants.some(y=>y.id===id)),'Exclusiones inválidas.');x.excludes=[...new Set<string>(p.excludes)];}}
export function reveal(e:Event,p:any){requireThat(e.enabled&&e.status==='DRAWN','El sorteo no está disponible.');requireThat(/^\d{3}$/.test(String(p.pin)),'Introduce tu código de tres dígitos.');const cache=CacheService.getScriptCache();const k='attempts:'+e.id;const count=Number(cache.get(k)||0);requireThat(count<15,'Demasiados intentos. Intenta en 10 minutos.');const pin=String(p.pin);const x=e.participants.find(x=>x.pin===pin);if(!x){cache.put(k,String(count+1),600);throw new Error('No encontramos ese código.');}const target=e.participants.find(y=>y.id===x.recipient);requireThat(target,'No encontramos tu amigo secreto.');const questions=questionsForEvent(e),indices=questions.map((_,i)=>i).filter(i=>!e.detective?.enabled||![e.detective.clue,e.detective.story].includes(i));return {name:target.name,avatar:target.avatar,answers:indices.map(i=>target.answers[i]),questions:indices.map(i=>questions[i])};}


// Both operations authenticate against the current event and use the same PIN attempt budget as reveal.
function ownParticipant(e:Event,p:any){
    requireThat(e.enabled&&e.status==='OPEN'&&!e.registrationPaused,'Las inscripciones están cerradas.');
    requireThat(typeof p.pin==='string'&&/^\d{3}$/.test(p.pin),'Introduce tu código de tres dígitos.');
    const cache=CacheService.getScriptCache(),k='attempts:'+e.id,count=Number(cache.get(k)||0);
    requireThat(count<15,'Demasiados intentos. Intenta en 10 minutos.');
    const x=e.participants.find(x=>x.pin===p.pin);
    if(!x){cache.put(k,String(count+1),600);throw new Error('No encontramos ese código.');}
    return x;
}
export function ownLetter(e:Event,p:any){
    const x=ownParticipant(e,p);
    return {name:x.name,avatar:x.avatar,answers:x.answers,childhoodPhoto:x.childhoodPhoto?loadPhoto(x.childhoodPhoto):null};
}
export function updateOwnLetter(e:Event,p:any){
    const x=ownParticipant(e,p),questions=questionsForEvent(e),photo=photoQuestionForEvent(e),d=e.detective;
    const sharing=d?.enabled?{clue:d.clue,story:d.story,photos:d.photos}:null;
    requireThat(sameFormVersion(p.questionVersion,questions)&&sameFormVersion(p.photoVersion,photo)&&sameFormVersion(p.detectiveVersion,sharing),'El formulario cambió. Vuelve a abrir tu carta.');
    requireThat(Array.isArray(p.answers)&&p.answers.length===questions.length&&p.answers.every((a:unknown)=>typeof a==='string'),'Completa las preguntas.');
    const answers=p.answers.map((a:unknown)=>clean(a,1500));requireThat(answers.every(Boolean),'Responde todas las preguntas.');
    requireThat(['keep','replace','remove'].includes(p.photoAction),'Acción de foto inválida.');
    requireThat(p.photoAction!=='replace'||(photo.enabled&&typeof p.childhoodPhoto==='string'&&p.childhoodPhoto.trim()),'Adjunta una fotografía válida.');
    requireThat(!photo.enabled||!photo.required||p.photoAction==='replace'||(p.photoAction==='keep'&&x.childhoodPhoto),'Adjunta la fotografía solicitada.');
    const old=x.childhoodPhoto;
    if(p.photoAction==='replace')x.childhoodPhoto=savePhoto(p.childhoodPhoto);
    if(p.photoAction==='remove')delete x.childhoodPhoto;
    x.answers=answers;
    return old&&old!==x.childhoodPhoto?old:undefined;
}
