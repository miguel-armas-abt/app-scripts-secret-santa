export type Status = 'OPEN'|'DRAWN'|'COMPLETED';
export interface Participant {id:string; name:string; avatar:string; pin:string; answers:string[]; excludes:string[]; recipient?:string; childhoodPhoto?:string}
export interface Rule {emoji:string; text:string}
export interface Question {text:string; description:string; example:string}
export interface PhotoQuestion extends Question {enabled:boolean; required:boolean}
export interface DetectiveCard {id:string; owner:string; kind:'photo'|'clue'|'story'; content:string}
export interface Detective {enabled:boolean;time:string;clue:number;story:number;photos:boolean;detail?:string;cards?:DetectiveCard[]}
export interface Event {detective?:Detective;photoQuestion?:PhotoQuestion;questions?:Question[];rules?:Rule[]; id:string; title:string; date:string; status:Status; enabled:boolean; registrationPaused?:boolean; agenda:{time:string;description:string;detail?:string}[]; participants:Participant[]; photos:string[]}
export interface Room {id:string; name:string; events:Event[]}
export interface Store {rooms:Room[]}
export const AVATARS=['🎅','🤶','🦌','⛄','🧝','🐧','🎄','🧸','🦊','🐻','🍪','🌟'];
export function requireThat(condition:unknown,message:string): asserts condition {if(!condition)throw new Error(message);}
export function clean(value:unknown,max=200):string {return String(value??'').trim().slice(0,max);}

export function legacyQuestions():Question[]{return [['¿Qué te gustaría encontrar al abrir tu regalo?','Da tres ideas que te harían decir «¡Esto sí lo voy a usar!». Cuéntanos el estilo o para qué lo usarías.','Una prensa francesa pequeña para dos tazas; una maceta de cerámica terracota para mi albahaca; una lonchera térmica compacta.'],['¿Hay algo que prefieras no incluir en el regalo?','Cuéntanos qué tienes de sobra, qué no usas o qué ingrediente debes evitar.','Tazas, polos que prefiero probarme o alimentos con maní.'],['¿Qué te entusiasma últimamente?','Algo que disfrutas, un pasatiempo o algo que quieres probar. Una o dos frases bastan.','Cocinar el arroz con leche de mi abuela, escuchar cumbia o armar rompecabezas.'],['¿Qué colores y/o estilos te representan?','Dinos qué tonos, estampados o estilos te gustan.','Colores vivos en detalles pequeños o rayas verdes y azules.']].map(([text,description,example])=>({text,description,example}));}
export function defaultQuestions():Question[]{return [
    {text:'¿Qué regalo disfrutarías de verdad?',description:'Danos hasta tres ideas concretas. Si importa la talla, el color o el estilo, suelta el dato.',example:'Un set de accesorios para preparar cócteles, un polo oversize negro talla M o un juego de mesa para las previas.'},
    {text:'¿Qué regalo definitivamente no va contigo?',description:'Lo que ya tienes de sobra, no usarías o no puedes consumir.',example:'Nada de ollas ni electrodomésticos para la cocina. ¡El regalo es para mí, no para la casa! Tampoco peluches, agendas ni ropa con grandes estampados.'},
    {text:'¿Qué gusto o costumbre te delata?',description:'Algo muy tuyo. Tu amigo secreto puede usarlo para elegir el regalo o dar una pista al entregártelo.',example:'Si veo una película de terror, termino durmiendo con la luz prendida. Si hay una parrilla, termino haciendo de chef.'},
    {text:'¿Qué dato sobre ti no se esperaría el grupo?',description:'Una habilidad, manía o gusto poco conocido. Que dé para sospechar, no para adivinar al toque.',example:'Sé hacer malabares con tres limones, pero nunca lo he demostrado en una reunión.'},
    {text:'¿Qué roche te pasó que, con un poco de malicia, podríamos descubrir que fue tuyo?',description:'Cuéntanos una anécdota graciosa que tenga algo de tu personalidad, tus costumbres o tu estilo de vida. Deja un par de pistas, pero no te delates al toque.',example:'Una vez me hice el conocedor de vinos en una cena. Estuve hablando de sus notas frutales hasta que me dijeron que estaba tomando sangría.'}
];}
export function defaultPhotoQuestion():PhotoQuestion{return {enabled:true,required:true,text:'¿Cómo era tu versión mini?',description:'Sube una foto de cuando eras bebé. Mejor si no es la típica que todos conocen.',example:'Una foto de tu primer cumpleaños, con un peinado imposible o haciendo una travesura.'};}
export function photoQuestionForEvent(e:Event):PhotoQuestion{const q=e.photoQuestion??defaultPhotoQuestion();return {...q,required:q.required??true};}
export function questionsForEvent(e:Event):Question[]{return e.questions??(e.participants.length?legacyQuestions():defaultQuestions());}
// Compare JSON values independently of transport-specific object key ordering.
export function sameFormVersion(version:unknown,value:unknown):boolean {
    if(typeof version!=='string')return false;
    const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
    try{return JSON.stringify(canonical(JSON.parse(version)))===JSON.stringify(canonical(value));}catch{return false;}
}
export function registrationVersions(e:Event){const d=e.detective;return {questionVersion:JSON.stringify(questionsForEvent(e)),photoVersion:JSON.stringify(photoQuestionForEvent(e)),detectiveVersion:JSON.stringify(d?.enabled?{clue:d.clue,story:d.story,photos:d.photos}:null)};}
export const RULE_EMOJIS=['🎁','💌','🤐','✨','🎄','⭐','🎅','🤶','🦌','⛄','🧸','❤️','💚','🎀','🔔','🍪','🤝','😊','🎉','📸','🕯️','❄️','💫','📝','⏰','🙌','🤫','🛍️','🎊','☕'];
export function defaultRules():Rule[]{return [
    {emoji:'🎁',text:'Envuelve tu regalo con cariño.'},
    {emoji:'💌',text:'Incluye una carta para tu amigo.'},
    {emoji:'🤐',text:'Nada de preguntar quién te tocó.'},
    {emoji:'✨',text:'Lo importante es pensar en la otra persona.'}
];}
