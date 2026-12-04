import {Store,requireThat} from './Model';
const props=()=>PropertiesService.getScriptProperties();
function sheet(){const id=props().getProperty('STORE_ID');requireThat(id,'La aplicación aún no está configurada.');return SpreadsheetApp.openById(id).getSheets()[0];}
// Store one room per sequence of chunks; a single setValues writes the complete snapshot.
function read():Store {const s=sheet();const n=s.getLastRow();if(!n)return {rooms:[]};const raw=s.getRange(1,1,n,1).getValues().map((r:unknown[])=>String(r[0]).slice(1)).join('');const data:Store=JSON.parse(raw);for(const room of data.rooms)for(const event of room.events){const status:string=event.status;if(status==='DRAFT'||status==='LOCKED')event.status='OPEN';}return data;}
function write(data:Store){const s=sheet();const raw=JSON.stringify(data);const chunks=raw.match(/[\s\S]{1,20000}/g)||[''];const n=Math.max(s.getLastRow(),chunks.length);if(n>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),n-s.getMaxRows());s.getRange(1,1,n,1).setValues(Array.from({length:n},(_,i)=>[i<chunks.length?'#'+chunks[i]:'']));SpreadsheetApp.flush();}
function logTiming(event:string,action:string,elapsedMs:number){
    console.log(JSON.stringify({event,action,elapsedMs}));
}
function timed<T>(event:string,action:string,fn:()=>T):T {
    const started=Date.now();
    try{return fn();}finally{logTiming(event,action,Date.now()-started);}
}
function withStoreLock<T>(fn:()=>T,action:string):T {
    const lock=LockService.getScriptLock();
    const started=Date.now();
    try{lock.waitLock(15000);}catch(error){logTiming('lock.timeout',action,Date.now()-started);throw error;}
    const acquired=Date.now();
    logTiming('lock.acquired',action,acquired-started);
    try{return fn();}finally{lock.releaseLock();logTiming('lock.released',action,Date.now()-acquired);}
}
function readSnapshot(action:string):Store {
    // getLastRow and getValues are separate calls. A concurrent expansion can
    // truncate a snapshot; retry only JSON parsing failures, never return partial data.
    for(let attempt=0;;attempt++){
        try{return timed('store.read',action,read);}catch(error){
            if(!(error instanceof SyntaxError)||attempt>=2)throw error;
            logTiming('store.read.retry',action,0);
            Utilities.sleep(100*(attempt+1));
        }
    }
}
export function transaction<T>(fn:(data:Store)=>T,mutate=false,serialize=false,action='internal'):T {
    const started=Date.now();
    // Never log RPC payloads, PINs, keys, or user-provided error messages.
    const label=/^(admin|guest)\.[A-Za-z]+$/.test(action)?action:'internal';
    try{
        const result=!mutate&&!serialize
            ? timed('store.process',label,()=>fn(readSnapshot(label)))
            : withStoreLock(()=>{
                const data=readSnapshot(label);
                const result=timed('store.process',label,()=>fn(data));
                if(mutate)timed('store.write',label,()=>write(data));
                return result;
            },label);
        logTiming('rpc.completed',label,Date.now()-started);
        return result;
    }catch(error){logTiming('rpc.failed',label,Date.now()-started);throw error;}
}
export function setup(){const p=props();const lock=LockService.getScriptLock();lock.waitLock(15000);try{if(!p.getProperty('STORE_ID'))p.setProperty('STORE_ID',SpreadsheetApp.create('Nuestro amigo secreto · Datos privados').getId());if(!p.getProperty('PHOTO_FOLDER'))p.setProperty('PHOTO_FOLDER',DriveApp.createFolder('Nuestro amigo secreto · Recuerdos privados').getId());if(!p.getProperty('ADMIN_KEY'))p.setProperty('ADMIN_KEY',Utilities.getUuid()+Utilities.getUuid());console.log('Setup completed.');}finally{lock.releaseLock();}}
export function admin(key:unknown){requireThat(typeof key==='string'&&key.length>30&&key===props().getProperty('ADMIN_KEY'),'Enlace de administración inválido.');}
export function savePhoto(data:string){const m=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data);requireThat(m&&m[2].length<=1800000,'Imagen no válida o demasiado grande.');const bytes=Utilities.base64Decode(m[2]);return DriveApp.getFolderById(props().getProperty('PHOTO_FOLDER')!).createFile(Utilities.newBlob(bytes,'image/'+m[1],Utilities.getUuid()+'.'+m[1])).getId();}
export function loadPhoto(id:string){const b=DriveApp.getFileById(id).getBlob();return 'data:'+b.getContentType()+';base64,'+Utilities.base64Encode(b.getBytes());}

export function trashPhotos(ids:string[]){for(const id of ids){const file=DriveApp.getFileById(id);if(!file.isTrashed())file.setTrashed(true);}}
