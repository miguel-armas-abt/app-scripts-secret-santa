import {Store,requireThat} from './Model';
const props=()=>PropertiesService.getScriptProperties();
function sheet(){const id=props().getProperty('STORE_ID');requireThat(id,'La aplicación aún no está configurada.');return SpreadsheetApp.openById(id).getSheets()[0];}
// Store one room per sequence of chunks; a single setValues writes the complete snapshot.
function read():Store {const s=sheet();const n=s.getLastRow();if(!n)return {rooms:[]};const raw=s.getRange(1,1,n,1).getValues().map((r:unknown[])=>String(r[0]).slice(1)).join('');return JSON.parse(raw);}
function write(data:Store){const s=sheet();const raw=JSON.stringify(data);const chunks=raw.match(/[\s\S]{1,20000}/g)||[''];const n=Math.max(s.getLastRow(),chunks.length);if(n>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),n-s.getMaxRows());s.getRange(1,1,n,1).setValues(Array.from({length:n},(_,i)=>[i<chunks.length?'#'+chunks[i]:'']));SpreadsheetApp.flush();}
export function transaction<T>(fn:(data:Store)=>T, mutate=false):T {const lock=LockService.getScriptLock();lock.waitLock(15000);try{const data=read();const result=fn(data);if(mutate)write(data);return result;}finally{lock.releaseLock();}}
export function setup(){const p=props();const lock=LockService.getScriptLock();lock.waitLock(15000);try{if(!p.getProperty('STORE_ID'))p.setProperty('STORE_ID',SpreadsheetApp.create('Nuestro amigo secreto · Datos privados').getId());if(!p.getProperty('PHOTO_FOLDER'))p.setProperty('PHOTO_FOLDER',DriveApp.createFolder('Nuestro amigo secreto · Recuerdos privados').getId());if(!p.getProperty('ADMIN_KEY'))p.setProperty('ADMIN_KEY',Utilities.getUuid()+Utilities.getUuid());console.log('ADMIN_KEY: '+p.getProperty('ADMIN_KEY'));}finally{lock.releaseLock();}}
export function admin(key:unknown){requireThat(typeof key==='string'&&key.length>30&&key===props().getProperty('ADMIN_KEY'),'Enlace de administración inválido.');}
export function savePhoto(data:string){const m=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data);requireThat(m&&m[2].length<=1800000,'Imagen no válida o demasiado grande.');const bytes=Utilities.base64Decode(m[2]);return DriveApp.getFolderById(props().getProperty('PHOTO_FOLDER')!).createFile(Utilities.newBlob(bytes,'image/'+m[1],Utilities.getUuid()+'.'+m[1])).getId();}
export function loadPhoto(id:string){const b=DriveApp.getFileById(id).getBlob();return 'data:'+b.getContentType()+';base64,'+Utilities.base64Encode(b.getBytes());}

export function trashPhotos(ids:string[]){for(const id of ids){const file=DriveApp.getFileById(id);if(!file.isTrashed())file.setTrashed(true);}}
