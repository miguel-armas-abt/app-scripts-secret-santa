import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const dir=mkdtempSync(join(tmpdir(),'santa-admin-'));
function compile(from,to){mkdirSync(to,{recursive:true});for(const entry of readdirSync(from,{withFileTypes:true})){if(entry.isDirectory())compile(join(from,entry.name),join(to,entry.name));else if(entry.name.endsWith('.ts'))writeFileSync(join(to,entry.name.replace(/\.ts$/,'.js')),ts.transpileModule(readFileSync(join(from,entry.name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText);}}
compile('src/main',dir);writeFileSync(join(dir,'package.json'),' {"type":"commonjs"}');
const {rpc}=require(join(dir,'index.js'));
const key='k'.repeat(64);
function fixture(){const event={id:'e',title:'Navidad',date:'2099-12-24T23:00:00.000Z',status:'DRAWN',enabled:true,participants:[{id:'p',pin:'025',answers:['x'],excludes:[],recipient:'q'}],agenda:[{time:'18:00',description:'Regalos'}],photos:['a','b']};const other={...event,id:'other',photos:['c'],enabled:false};let data={rooms:[{id:'r',name:'Familia',events:[event,other]},{id:'keep',name:'Amigos',events:[{...event,id:'keep-event',photos:['d']}]}]};const trashed=new Set(),cache=new Set(['attempts:e','attempts:other','attempts:keep-event']);const state={fail:null};globalThis.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='ADMIN_KEY'?key:'store'})};globalThis.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};globalThis.SpreadsheetApp={openById:()=>({getSheets:()=>[{getLastRow:()=>1,getMaxRows:()=>100,getRange:()=>({getValues:()=>[['#'+JSON.stringify(data)]],setValues:rows=>{data=JSON.parse(rows.map(r=>r[0].slice(1)).join(''))}})}]}),flush(){}};globalThis.DriveApp={getFileById:id=>({isTrashed:()=>trashed.has(id),setTrashed:()=>{if(state.fail===id)throw Error('Drive unavailable');trashed.add(id)}})};globalThis.CacheService={getScriptCache:()=>({remove:k=>cache.delete(k)})};return {state,trashed,cache,get data(){return data},call:(action,p={})=>rpc(action,{key,room:'r',event:'e',...p})};}
test('deletion requires admin key and explicit confirmation',()=>{const f=fixture();assert.throws(()=>f.call('admin.deleteEvent',{key:'wrong',confirm:true}));assert.throws(()=>f.call('admin.deleteEvent'));assert.equal(f.data.rooms[0].events.length,2);assert.equal(f.trashed.size,0)});
test('deletion removes nested artifacts, trashes only event photos and clears cache',()=>{const f=fixture();assert.equal(f.call('admin.deleteEvent',{confirm:true}),true);assert.deepEqual(f.data.rooms[0].events.map(e=>e.id),['other']);assert.deepEqual([...f.trashed],['a','b']);assert.deepEqual([...f.cache],['attempts:other','attempts:keep-event']);assert.throws(()=>f.call('guest.reveal',{pin:'123'}));assert.throws(()=>f.call('guest.photo',{photo:'a'}))});
test('partial Drive failure preserves event reference and allows retry',()=>{const f=fixture();f.state.fail='b';assert.throws(()=>f.call('admin.deleteEvent',{confirm:true}));assert.equal(f.data.rooms[0].events.length,2);f.state.fail=null;f.call('admin.deleteEvent',{confirm:true});assert.equal(f.data.rooms[0].events.length,1);assert.deepEqual([...f.trashed],['a','b'])});
test('edit preserves participants and photos',()=>{const f=fixture();f.call('admin.updateEvent',{title:'Nueva Navidad',date:'2099-12-25T23:00:00Z'});const e=f.data.rooms[0].events[0];assert.equal(e.title,'Nueva Navidad');assert.equal(e.participants.length,1);assert.deepEqual(e.photos,['a','b']);assert.throws(()=>f.call('admin.updateEvent',{title:'',date:'bad'}))});
process.on('exit',()=>rmSync(dir,{recursive:true,force:true}));

test('room deletion requires admin authorization and confirmation',()=>{const f=fixture();assert.throws(()=>f.call('admin.deleteRoom',{key:'wrong',confirm:true}));assert.throws(()=>f.call('admin.deleteRoom'));assert.equal(f.data.rooms.length,2);assert.equal(f.trashed.size,0)});
test('room deletion cascades all events and preserves other rooms',()=>{const f=fixture();assert.equal(f.call('admin.deleteRoom',{confirm:true}),true);assert.deepEqual(f.data.rooms.map(r=>r.id),['keep']);assert.deepEqual([...f.trashed],['a','b','c']);assert.deepEqual([...f.cache],['attempts:keep-event']);assert.throws(()=>f.call('guest.state'));assert.equal(f.call('guest.state',{room:'keep'}).name,'Amigos')});
test('room deletion can retry after failure in a later event',()=>{const f=fixture();f.state.fail='c';assert.throws(()=>f.call('admin.deleteRoom',{confirm:true}));assert.equal(f.data.rooms[0].events.length,2);f.state.fail=null;f.call('admin.deleteRoom',{confirm:true});assert.deepEqual(f.data.rooms.map(r=>r.id),['keep']);assert.deepEqual([...f.trashed],['a','b','c'])});
test('empty room can be deleted',()=>{const f=fixture();globalThis.Utilities={getUuid:()=> 'empty'};f.call('admin.createRoom',{name:'Vacía'});f.call('admin.deleteRoom',{room:'empty',confirm:true});assert.deepEqual(f.data.rooms.map(r=>r.id),['r','keep']);assert.equal(f.trashed.size,0)});


test('undo draw requires admin authorization and explicit confirmation',()=>{
    const f=fixture();
    assert.throws(()=>f.call('admin.manage',{action:'undoDraw',key:'wrong',confirm:true}));
    assert.throws(()=>f.call('admin.manage',{action:'undoDraw'}));
    assert.equal(f.data.rooms[0].events[0].status,'DRAWN');
    assert.equal(f.data.rooms[0].events[0].participants[0].recipient,'q');
});
test('undo draw preserves all other event data and isolates other events',()=>{
    const f=fixture();
    const expected=JSON.parse(JSON.stringify(f.data));
    const e=expected.rooms[0].events[0];e.status='LOCKED';e.participants.forEach(x=>delete x.recipient);
    assert.equal(f.call('admin.manage',{action:'undoDraw',confirm:true}),true);
    assert.deepEqual(f.data,expected);
    assert.equal(f.trashed.size,0);
    assert.deepEqual(f.call('guest.state').events[0].photos,['a','b']);
    assert.throws(()=>f.call('guest.reveal',{pin:'123'}),/sorteo no está disponible/);
    assert.throws(()=>f.call('guest.photo',{photo:'c'}),/Foto no disponible/);
});
test('undo draw permits reopening registration but cannot be repeated',()=>{
    const f=fixture();f.call('admin.manage',{action:'undoDraw',confirm:true});
    assert.throws(()=>f.call('admin.manage',{action:'undoDraw',confirm:true}));
    f.call('admin.manage',{action:'open'});
    assert.equal(f.data.rooms[0].events[0].status,'OPEN');
    assert.throws(()=>f.call('admin.manage',{action:'undoDraw',confirm:true}));
});
test('completed events cannot be reverted',()=>{
    const f=fixture();f.call('admin.manage',{action:'undoDraw',confirm:true});
    // The fixture date is in the future, so use an isolated service-level check.
    const {manage}=require(join(dir,'entrypoint/events/EventService.js'));
    const r=f.data.rooms[0],e=r.events[0];e.status='COMPLETED';
    assert.throws(()=>manage(r,e,{action:'undoDraw',confirm:true}));
    assert.equal(e.status,'COMPLETED');
});
test('a new draw assigns valid recipients after rollback',()=>{
    const {manage}=require(join(dir,'entrypoint/events/EventService.js'));
    const r={events:[]},e={status:'DRAWN',enabled:true,participants:[{id:'a',excludes:[],recipient:'b'},{id:'b',excludes:[],recipient:'a'}],photos:[]};r.events.push(e);
    manage(r,e,{action:'undoDraw',confirm:true});manage(r,e,{action:'draw'});
    assert.equal(e.status,'DRAWN');assert.deepEqual(e.participants.map(x=>x.recipient),['b','a']);
});

test('memories are visible from registration and stay private when hidden',()=>{
    const f=fixture();
    globalThis.DriveApp.getFileById=id=>({getBlob:()=>({getContentType:()=> 'image/jpeg',getBytes:()=>[1]})});
    globalThis.Utilities={base64Encode:()=> 'AQ=='};
    f.call('admin.manage',{action:'undoDraw',confirm:true});
    for(const action of ['open','lock']){
        f.call('admin.manage',{action});
        assert.deepEqual(f.call('guest.state').events[0].photos,['a','b']);
        assert.equal(f.call('guest.photo',{photo:'a'}),'data:image/jpeg;base64,AQ==');
    }
    f.call('admin.manage',{action:'disable'});
    assert.equal(f.call('guest.state').events.length,0);
    assert.throws(()=>f.call('guest.photo',{photo:'a'}),/Foto no disponible/);
});
test('photo uploads allowed from OPEN through DRAWN only',()=>{
    const {manage}=require(join(dir,'entrypoint/events/EventService.js'));
    fixture();
    globalThis.Utilities={base64Decode:()=>[1],newBlob:()=>({}),getUuid:()=> 'photo'};
    globalThis.DriveApp.getFolderById=()=>({createFile:()=>({getId:()=> 'new-photo'})});
    for(const status of ['DRAFT','OPEN','LOCKED','DRAWN','COMPLETED']){
        const e={status,photos:[]};const upload=()=>manage({events:[e]},e,{action:'photo',data:'data:image/jpeg;base64,AQ=='});
        if(['OPEN','LOCKED','DRAWN'].includes(status)){upload();assert.deepEqual(e.photos,['new-photo']);}
        else{assert.throws(upload);assert.deepEqual(e.photos,[]);}
    }
});

test('legacy and new events receive default rules',()=>{const f=fixture();const rules=f.call('guest.state').events[0].rules;assert.deepEqual(rules.map(r=>r.emoji),['🎁','💌','🤐','✨']);globalThis.Utilities={getUuid:()=> 'new'};const e=f.call('admin.createEvent',{title:'Nuevo',date:'2099-12-25T23:00:00Z'});assert.deepEqual(e.rules,rules)});
test('rules are configurable per event, including empty lists',()=>{const f=fixture();const rules=[{emoji:'🎄',text:'Trae una carta'}];f.call('admin.manage',{action:'rules',rules});assert.deepEqual(f.call('guest.state').events[0].rules,rules);assert.equal(f.data.rooms[0].events[1].rules,undefined);f.call('admin.manage',{action:'rules',rules:[]});assert.deepEqual(f.call('guest.state').events[0].rules,[])});
test('invalid or unauthorized rules do not alter data',()=>{const f=fixture();for(const rules of [[{emoji:'bad',text:'x'}],[{emoji:'🎁',text:' '}],Array(21).fill({emoji:'🎁',text:'x'}),null])assert.throws(()=>f.call('admin.manage',{action:'rules',rules}));assert.throws(()=>f.call('admin.manage',{action:'rules',rules:[],key:'wrong'}));assert.equal(f.data.rooms[0].events[0].rules,undefined)});

function pinFixture(){
    const f=fixture();let id=0;
    globalThis.Utilities={getUuid:()=>`new-${++id}`};
    globalThis.ScriptApp={getService:()=>({getUrl:()=> 'https://example.com'})};
    Object.assign(f.data.rooms[0].events[0].participants[0],{name:'First',avatar:'🎅'});
    f.call('admin.manage',{action:'undoDraw',confirm:true});f.call('admin.manage',{action:'open'});
    return f;
}
test('registration generates unique three-digit codes without accepting a client PIN',()=>{
    const f=pinFixture(),seen=new Set(['025']);
    for(let i=0;i<20;i++){
        const result=f.call('guest.register',{name:`Guest ${i}`,avatar:'🎅',answers:['a','b','c','d'],pin:'025'});
        assert.match(result.pin,/^[0-9]{3}$/);assert.ok(!seen.has(result.pin));seen.add(result.pin);
        const x=f.data.rooms[0].events[0].participants.at(-1);
        assert.equal(x.pin,result.pin);
        assert.deepEqual(Object.keys(x).sort(),['answers','avatar','excludes','id','name','pin']);
    }
});
test('admin list exposes codes only to authorized admin and preserves leading zeros',()=>{
    const f=pinFixture();
    const guest=f.call('guest.state'),admin=f.call('admin.list');
    assert.equal(admin.rooms[0].events[0].participants[0].pin,'025');
    assert.throws(()=>f.call('admin.list',{key:'wrong'}));
    assert.deepEqual(Object.keys(guest.events[0].participants[0]).sort(),['avatar','name']);
});
test('draw reveal uses direct PIN comparison and retains attempt limit',()=>{
    const f=pinFixture();
    f.call('guest.register',{name:'Second',avatar:'🎅',answers:['a','b','c','d']});
    f.call('admin.manage',{action:'lock'});f.call('admin.manage',{action:'draw'});
    const attempts=new Map();globalThis.CacheService={getScriptCache:()=>({get:k=>attempts.get(k),put:(k,v)=>attempts.set(k,v)})};
    assert.equal(f.call('guest.reveal',{pin:'025'}).name,'Second');
    const used=new Set(f.data.rooms[0].events[0].participants.map(x=>x.pin));
    const wrong=Array.from({length:1000},(_,i)=>String(i).padStart(3,'0')).find(p=>!used.has(p));
    for(let i=0;i<15;i++)assert.throws(()=>f.call('guest.reveal',{pin:wrong}),/No encontramos ese código/);
    assert.throws(()=>f.call('guest.reveal',{pin:'025'}),/Demasiados intentos/);
});
