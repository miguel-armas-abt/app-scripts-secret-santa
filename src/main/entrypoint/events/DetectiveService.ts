import {Event,DetectiveCard,clean,requireThat,questionsForEvent,photoQuestionForEvent} from '../../commons/Model';
import {loadPhoto} from '../../commons/StoreRepository';
export const DEFAULT_DETECTIVE_DETAIL='Habrá un mural con fotos, pistas y roches. Cada participante tendrá notas adhesivas de un color distinto. Escribe el nombre de tu sospechoso, pega tu nota junto al indicio y comparte tus teorías con el grupo.';
export function detectivePublic(e:Event){const d=e.detective;return d?.enabled?{enabled:true,time:d.time,detail:d.detail??DEFAULT_DETECTIVE_DETAIL,clue:d.clue,story:d.story,photos:d.photos}:null;}
export function detectiveManage(e:Event,p:any){
    requireThat(e.status!=='COMPLETED','El evento ya concluyó.');
    const d=e.detective;
    if(p.action==='configure'){
        requireThat(typeof p.enabled==='boolean','Configuración inválida.');
        if(!p.enabled){if(d){d.enabled=false;delete d.cards;}return;}
        const count=questionsForEvent(e).length;
        requireThat(typeof p.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time),'Indica la hora del juego.');
        requireThat([p.clue,p.story].every(i=>Number.isInteger(i)&&i>=-1&&i<count)&&!(p.clue>=0&&p.clue===p.story)&&typeof p.photos==='boolean'&&(!p.photos||photoQuestionForEvent(e).enabled)&&(p.clue>=0||p.story>=0||p.photos),'Selecciona fuentes de pistas distintas y disponibles.');
        requireThat(!e.participants.length||(d?.enabled&&d.clue===p.clue&&d.story===p.story&&d.photos===p.photos),'Configura las fuentes antes de recibir inscripciones.');
        requireThat(p.detail===undefined||typeof p.detail==='string','Detalle de actividad inválido.');
        e.detective={enabled:true,time:p.time,clue:p.clue,story:p.story,photos:p.photos,detail:p.detail===undefined?(d?.detail??DEFAULT_DETECTIVE_DETAIL):clean(p.detail,2000),...(d?.cards?{cards:d.cards}:{})};return;
    }
    requireThat(d?.enabled,'Activa El mejor detective primero.');
    if(p.action==='reset'){delete d.cards;return;}
    requireThat(p.action==='prepare'&&p.confirm===true&&e.enabled&&e.status==='DRAWN','Confirma la preparación después del sorteo.');
    requireThat(!d.cards,'El pizarrón ya está preparado.');
    const cards:DetectiveCard[]=[];
    for(const x of e.participants){
        if(d.photos&&x.childhoodPhoto)cards.push({id:Utilities.getUuid(),owner:x.id,kind:'photo',content:x.childhoodPhoto});
        for(const [kind,i] of [['clue',d.clue],['story',d.story]] as const){const content=x.answers[i]?.trim();if(i>=0&&content&&!/^(paso|prefiero no responder|no aplica)[.!]?$/i.test(content))cards.push({id:Utilities.getUuid(),owner:x.id,kind,content});}
    }
    requireThat(cards.length>0,'Todavía no hay pistas para mostrar.');
    for(let i=cards.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];}
    d.cards=cards;
}
function prepared(e:Event){requireThat(e.enabled&&e.status==='DRAWN'&&e.detective?.enabled&&e.detective.cards,'El pizarrón todavía no está disponible.');return e.detective.cards;}
export function detectiveBoard(e:Event){
    const cards=prepared(e);
    return {cards:cards.map((c,i)=>({id:c.id,number:i+1,kind:c.kind,text:c.kind==='photo'?'':c.content,owner:e.participants.find(x=>x.id===c.owner)?.name})),people:e.participants.map((x,i)=>({name:x.name,avatar:x.avatar,label:String(i+1).padStart(2,'0'),color:`hsl(${Math.round(i*137.508)%360} 66% ${i%2?73:84}%)`}))};
}
export function detectivePhoto(e:Event,id:unknown){const card=prepared(e).find(c=>c.id===id&&c.kind==='photo');requireThat(card,'Foto no disponible.');return loadPhoto(card.content);}
