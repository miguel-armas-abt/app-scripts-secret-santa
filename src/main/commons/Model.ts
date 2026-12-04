export type Status = 'DRAFT'|'OPEN'|'LOCKED'|'DRAWN'|'COMPLETED';
export interface Participant {id:string; name:string; avatar:string; pin:string; answers:string[]; excludes:string[]; recipient?:string}
export interface Rule {emoji:string; text:string}
export interface Event {rules?:Rule[]; id:string; title:string; date:string; status:Status; enabled:boolean; agenda:{time:string;description:string}[]; participants:Participant[]; photos:string[]}
export interface Room {id:string; name:string; events:Event[]}
export interface Store {rooms:Room[]}
export const AVATARS=['🎅','🤶','🦌','⛄','🧝','🐧','🎄','🧸','🦊','🐻','🍪','🌟'];
export function requireThat(condition:unknown,message:string): asserts condition {if(!condition)throw new Error(message);}
export function clean(value:unknown,max=200):string {return String(value??'').trim().slice(0,max);}

export const RULE_EMOJIS=['🎁','💌','🤐','✨','🎄','⭐','🎅','🤶','🦌','⛄','🧸','❤️','💚','🎀','🔔','🍪','🤝','😊','🎉','📸','🕯️','❄️','💫','📝','⏰','🙌','🤫','🛍️','🎊','☕'];
export function defaultRules():Rule[]{return [
    {emoji:'🎁',text:'Envuelve tu regalo con cariño.'},
    {emoji:'💌',text:'Incluye una carta para tu amigo.'},
    {emoji:'🤐',text:'Nada de preguntar quién te tocó.'},
    {emoji:'✨',text:'Lo importante es pensar en la otra persona.'}
];}
