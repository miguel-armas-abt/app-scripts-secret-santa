import {Participant} from '../../commons/Model';
export function draw(participants:Pick<Participant,'id'|'excludes'>[],random=Math.random):Record<string,string>|null {
 const shuffle=<T>(a:T[]):T[]=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
 const owners=new Map<string,string>();const choices=new Map(participants.map(p=>[p.id,shuffle(participants.filter(q=>q.id!==p.id&&!p.excludes.includes(q.id)).map(q=>q.id))]));
 function augment(id:string,seen:Set<string>):boolean {for(const target of choices.get(id)||[]){if(seen.has(target))continue;seen.add(target);const owner=owners.get(target);if(!owner||augment(owner,seen)){owners.set(target,id);return true;}}return false;}
 for(const p of shuffle([...participants]))if(!augment(p.id,new Set()))return null;
 return Object.fromEntries([...owners].map(([target,owner])=>[owner,target]));
}
