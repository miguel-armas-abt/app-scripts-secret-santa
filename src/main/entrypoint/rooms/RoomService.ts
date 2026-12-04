import {deleteEvent} from '../events/EventService';
import {Store,Room,clean,requireThat} from '../../commons/Model';
export function findRoom(data:Store,id:unknown){const r=data.rooms.find(r=>r.id===id);requireThat(r,'No encontramos esta sala.');return r;}
export function createRoom(data:Store,name:unknown){const n=clean(name,80);requireThat(n,'Escribe el nombre de la sala.');const r={id:Utilities.getUuid(),name:n,events:[]};data.rooms.push(r);return r;}

export function deleteRoom(data:Store,room:Room){
    for(const event of [...room.events])deleteEvent(room,event);
    data.rooms=data.rooms.filter(r=>r.id!==room.id);
}
