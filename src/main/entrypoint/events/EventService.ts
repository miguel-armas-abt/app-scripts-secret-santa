import {Room,Event,clean,requireThat,defaultRules,RULE_EMOJIS,defaultQuestions,defaultPhotoQuestion,photoQuestionForEvent} from '../../commons/Model';
import {draw} from './DrawHelper';
import {savePhoto,trashPhotos} from '../../commons/StoreRepository';
export function findEvent(room:Room,id:unknown){const e=room.events.find(e=>e.id===id);requireThat(e,'Evento no encontrado.');return e;}
export function createEvent(room:Room,p:any){const title=clean(p.title,100),date=new Date(p.date);requireThat(title&&Number.isFinite(date.getTime())&&date.getTime()>Date.now(),'Indica un nombre y una fecha futura.');const e:Event={id:Utilities.getUuid(),title,date:date.toISOString(),status:'OPEN',enabled:false,rules:defaultRules(),questions:defaultQuestions(),photoQuestion:defaultPhotoQuestion(),agenda:[],participants:[],photos:[]};room.events.push(e);return e;}
export function manage(room:Room,e:Event,p:any){switch(p.action){case 'enable':requireThat(e.status!=='COMPLETED','Evento concluido.');requireThat(!room.events.some(x=>x.id!==e.id&&x.enabled),'Deshabilita primero el otro evento.');e.enabled=true;break;case 'disable':e.enabled=false;break;case 'pauseRegistration':case 'resumeRegistration':requireThat(e.status==='OPEN','Las inscripciones solo se gestionan antes del sorteo.');if(p.action==='pauseRegistration')e.registrationPaused=true;else delete e.registrationPaused;break;case 'draw':requireThat(e.enabled&&e.status==='OPEN'&&e.participants.length>=2,'Publica el evento y reúne al menos dos participantes.');const result=draw(e.participants);requireThat(result,'No existe un sorteo válido con estas exclusiones.');e.participants.forEach(x=>x.recipient=result[x.id]);e.status='DRAWN';break;case 'undoDraw':requireThat(e.status==='DRAWN','Solo puedes deshacer un sorteo realizado.');requireThat(p.confirm===true,'Confirma que deseas deshacer el sorteo.');e.participants.forEach(x=>delete x.recipient);e.status='OPEN';delete e.registrationPaused;if(e.detective)delete e.detective.cards;break;case 'questions':updateQuestions(e,p.questions,p.photoQuestion);break;case 'rules':updateRules(e,p.rules);break;case 'agenda':requireThat(e.status!=='COMPLETED'&&Array.isArray(p.agenda)&&p.agenda.length<=30,'Agenda inválida.');e.agenda=p.agenda.map((a:any)=>{requireThat(/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)&&clean(a.description),'Completa hora y actividad.');requireThat(a.detail===undefined||typeof a.detail==='string','Detalle de actividad inválido.');return {time:a.time,description:clean(a.description,300),detail:clean(a.detail,2000)};}).sort((a:{time:string},b:{time:string})=>a.time.localeCompare(b.time));break;case 'photo':requireThat(['OPEN','DRAWN'].includes(e.status),'Puedes subir fotos desde la apertura de inscripciones y antes de concluir el evento.');requireThat(e.photos.length<15,'Puedes subir hasta 15 fotos por evento.');e.photos.push(savePhoto(p.data));break;case 'deletePhoto':requireThat(p.confirm===true,'Confirma la eliminación.');requireThat(typeof p.photo==='string'&&e.photos.includes(p.photo),'Foto no disponible.');trashPhotos([p.photo]);e.photos=e.photos.filter(id=>id!==p.photo);break;case 'complete':requireThat(e.status==='DRAWN'&&Date.now()>=Date.parse(e.date)&&e.photos.length>0,'Necesitas el sorteo, la fecha del evento y al menos una foto.');e.status='COMPLETED';e.enabled=false;break;default:throw new Error('Acción desconocida.');}}

export function deleteEvent(room:Room,e:Event){
    // Keep the event reference until all external cleanup succeeds; retries are safe.
    trashPhotos([...e.photos,...e.participants.flatMap(x=>x.childhoodPhoto?[x.childhoodPhoto]:[])]);
    CacheService.getScriptCache().remove('attempts:'+e.id);
    room.events=room.events.filter(x=>x.id!==e.id);
}
export function updateEvent(e:Event,p:any){
    requireThat(e.status!=='COMPLETED','El evento ya concluyó.');
    const title=clean(p.title,100),date=new Date(p.date);
    requireThat(title&&Number.isFinite(date.getTime()),'Indica un nombre y una fecha válida.');
    requireThat(date.toISOString()===e.date||date.getTime()>Date.now(),'La nueva fecha debe ser futura.');
    e.title=title;e.date=date.toISOString();
}

export function updateRules(e:Event,rules:unknown){
    requireThat(e.status!=='COMPLETED','El evento ya concluyó.');
    requireThat(Array.isArray(rules)&&rules.length<=20,'Puedes configurar hasta 20 reglas.');
    e.rules=rules.map(r=>{
        requireThat(r&&RULE_EMOJIS.includes(r.emoji)&&typeof r.text==='string'&&r.text.trim().length>0&&r.text.trim().length<=200,'Selecciona un emoji y escribe una regla de hasta 200 caracteres.');
        return {emoji:r.emoji,text:r.text.trim()};
    });
}

export function updateQuestions(e:Event,questions:unknown,photoQuestion?:any){
    requireThat(e.status==='OPEN','Solo puedes editar el formulario antes del sorteo.');
    requireThat(e.participants.length===0,'Solo puedes editar el formulario antes de recibir inscripciones. Elimina a todos los participantes para desbloquear la edición. Cerrar o reabrir las inscripciones no desbloquea el formulario.');
    requireThat(Array.isArray(questions)&&questions.length<=10,'Puedes configurar hasta 10 preguntas.');
    if(photoQuestion!==undefined){requireThat(photoQuestion&&typeof photoQuestion.enabled==='boolean'&&typeof photoQuestion.required==='boolean'&&typeof photoQuestion.text==='string'&&photoQuestion.text.trim().length>0&&photoQuestion.text.length<=300&&typeof photoQuestion.description==='string'&&photoQuestion.description.length<=1000&&typeof photoQuestion.example==='string'&&photoQuestion.example.length<=1500,'Configura una pregunta de foto válida.');e.photoQuestion={enabled:photoQuestion.enabled,required:photoQuestion.required,text:photoQuestion.text.trim(),description:photoQuestion.description.trim(),example:photoQuestion.example.trim()};}
    const previous=JSON.stringify(e.questions);
    e.questions=questions.map(q=>{
        requireThat(q&&typeof q.text==='string'&&q.text.trim().length>0&&q.text.trim().length<=300&&typeof q.description==='string'&&q.description.length<=1000&&typeof q.example==='string'&&q.example.length<=1500,'Completa la pregunta y respeta los límites de texto.');
        return {text:q.text.trim(),description:q.description.trim(),example:q.example.trim()};
    });
    if(e.detective&&(previous!==JSON.stringify(e.questions)||!photoQuestionForEvent(e).enabled&&e.detective.photos))delete e.detective;
}
