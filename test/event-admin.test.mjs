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
const {defaultQuestions,legacyQuestions,defaultPhotoQuestion}=require(join(dir,'commons/Model.js'));
const questionVersion=JSON.stringify(legacyQuestions());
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
    const e=expected.rooms[0].events[0];e.status='OPEN';e.participants.forEach(x=>delete x.recipient);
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
    {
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
    for(const status of ['OPEN','DRAWN','COMPLETED']){
        const e={status,photos:[]};const upload=()=>manage({events:[e]},e,{action:'photo',data:'data:image/jpeg;base64,AQ=='});
        if(['OPEN','DRAWN'].includes(status)){upload();assert.deepEqual(e.photos,['new-photo']);}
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
    f.data.rooms[0].events[0].photoQuestion={...defaultPhotoQuestion(),enabled:false};
    f.call('admin.manage',{action:'undoDraw',confirm:true});
    return f;
}
test('registration generates unique three-digit codes without accepting a client PIN',()=>{
    const f=pinFixture(),seen=new Set(['025']);
    for(let i=0;i<20;i++){
        const result=f.call('guest.register',{questionVersion,name:`Guest ${i}`,avatar:'🎅',answers:['a','b','c','d'],pin:'025'});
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
    f.call('guest.register',{questionVersion,name:'Second',avatar:'🎅',answers:['a','b','c','d']});
    f.call('admin.manage',{action:'draw'});
    const attempts=new Map();globalThis.CacheService={getScriptCache:()=>({get:k=>attempts.get(k),put:(k,v)=>attempts.set(k,v)})};
    assert.equal(f.call('guest.reveal',{pin:'025'}).name,'Second');
    const used=new Set(f.data.rooms[0].events[0].participants.map(x=>x.pin));
    const wrong=Array.from({length:1000},(_,i)=>String(i).padStart(3,'0')).find(p=>!used.has(p));
    for(let i=0;i<15;i++)assert.throws(()=>f.call('guest.reveal',{pin:wrong}),/No encontramos ese código/);
    assert.throws(()=>f.call('guest.reveal',{pin:'025'}),/Demasiados intentos/);
});

 test('questionnaire defaults and customization are scoped per event',()=>{
    const f=pinFixture();f.call('admin.participant',{action:'remove',participant:'p'});
    assert.deepEqual(f.call('guest.state').events[0].questions,defaultQuestions());
    const questions=[{text:'Tu hobby',description:'Cuéntanos',example:'Leer'}];
    f.call('admin.manage',{action:'questions',questions});
    assert.deepEqual(f.call('guest.state').events[0].questions,questions);
    assert.equal(f.data.rooms[0].events[1].questions,undefined);
    assert.throws(()=>f.call('admin.manage',{action:'questions',questions,key:'wrong'}));
    assert.throws(()=>f.call('guest.register',{questionVersion,name:'Old',avatar:'🎅',answers:['a']}),/formulario cambió/);
    assert.throws(()=>f.call('guest.register',{questionVersion:JSON.stringify(questions),name:'New',avatar:'🎅',answers:[]}));
    const result=f.call('guest.register',{questionVersion:JSON.stringify(questions),name:'New',avatar:'🎅',answers:['Leer']});
    assert.match(result.pin,/^[0-9]{3}$/);
    assert.throws(()=>f.call('admin.manage',{action:'questions',questions:[]}),/antes de recibir/);
 });
 test('questionnaire validation and fixed fields with no custom questions',()=>{
    const f=pinFixture();f.call('admin.participant',{action:'remove',participant:'p'});
    for(const questions of [null,[{text:' ',description:'',example:''}],Array(11).fill({text:'a',description:'',example:''})])assert.throws(()=>f.call('admin.manage',{action:'questions',questions}));
    f.call('admin.manage',{action:'questions',questions:[]});
    assert.throws(()=>f.call('guest.register',{questionVersion:'[]',name:'',avatar:'🎅',answers:[]}));
    assert.throws(()=>f.call('guest.register',{questionVersion:'[]',name:'New',avatar:'bad',answers:[]}));
    for(const name of ['New','Second'])f.call('guest.register',{questionVersion:'[]',name,avatar:'🎅',answers:[]});
    f.call('admin.manage',{action:'draw'});
    globalThis.CacheService={getScriptCache:()=>({get:()=>null})};
    const pin=f.data.rooms[0].events[0].participants[0].pin;
    assert.deepEqual(f.call('guest.reveal',{pin}).questions,[]);
 });

test('childhood photo is required when enabled, private, scoped, and deleted with the participant',()=>{
    const f=pinFixture();f.data.rooms[0].events[0].photoQuestion=defaultPhotoQuestion();
    globalThis.Utilities={getUuid:()=> 'new-person',base64Decode:()=>[1],newBlob:()=>({}),base64Encode:()=> 'AQ=='};
    globalThis.DriveApp.getFolderById=()=>({createFile:()=>({getId:()=> 'childhood-id'})});
    const original=globalThis.DriveApp.getFileById;
    globalThis.DriveApp.getFileById=id=>({...original(id),getBlob:()=>({getContentType:()=> 'image/jpeg',getBytes:()=>[1]})});
    const result=f.call('guest.register',{questionVersion,name:'Child',avatar:'🎅',answers:['a','b','c','d'],childhoodPhoto:'data:image/jpeg;base64,AQ=='});
    assert.match(result.pin,/^[0-9]{3}$/);
    assert.ok(!JSON.stringify(f.call('guest.state')).includes('childhood-id'));
    assert.ok(!JSON.stringify(f.call('admin.list')).includes('childhood-id'));
    assert.throws(()=>f.call('admin.participantProfile',{participant:'new-person'}),/Operaci/);
    assert.throws(()=>f.call('admin.childhoodPhoto',{participant:'new-person',key:'wrong'}));
    assert.throws(()=>f.call('guest.photo',{photo:'childhood-id'}));
    assert.throws(()=>f.call('admin.childhoodPhoto',{participant:'new-person',event:'other'}));
    assert.throws(()=>f.call('admin.childhoodPhoto',{participant:'new-person'}),/Operaci/);
    f.call('admin.participant',{participant:'new-person',action:'remove'});
    assert.ok(f.trashed.has('childhood-id'));
});
test('new suggested questions and event deletion include private photo',()=>{
    const f=fixture();globalThis.Utilities={getUuid:()=> 'new-event'};
    const e=f.call('admin.createEvent',{title:'New',date:'2099-12-25T23:00:00Z'});
    assert.equal(e.questions.length,5);
    f.data.rooms[0].events[0].participants[0].childhoodPhoto='private';
    f.call('admin.deleteEvent',{confirm:true});assert.ok(f.trashed.has('private'));
});

function detectiveFixture(){
    const f=fixture();const e=f.data.rooms[0].events[0];e.questions=defaultQuestions();e.status='OPEN';e.participants=[];
    let id=0;globalThis.Utilities={getUuid:()=> 'id-'+(++id),base64Decode:()=>[1],newBlob:()=>({}),base64Encode:()=> 'AQ=='};
    globalThis.DriveApp.getFolderById=()=>({createFile:()=>({getId:()=> 'private-photo'})});
    const original=globalThis.DriveApp.getFileById;globalThis.DriveApp.getFileById=id=>({...original(id),getBlob:()=>({getContentType:()=> 'image/jpeg',getBytes:()=>[1]})});
    globalThis.CacheService={getScriptCache:()=>({get:()=>null,put(){},remove(){}})};
    return f;
}
const detectiveConfig={action:'configure',enabled:true,time:'19:30',clue:3,story:4,photos:true};
const detectiveVersion=JSON.stringify({clue:3,story:4,photos:true});
function registerDetective(f,name,answers,photo=true){return f.call('guest.register',{name,avatar:'🎅',answers,questionVersion:JSON.stringify(defaultQuestions()),detectiveVersion,...(photo?{childhoodPhoto:'data:image/jpeg;base64,AQ=='}:{})});}
test('optional detective configuration and privacy before publication',()=>{
    const f=detectiveFixture();assert.equal(f.call('guest.state').events[0].detective,null);
    assert.throws(()=>f.call('admin.detective',{...detectiveConfig,key:'wrong'}));assert.throws(()=>f.call('admin.detective',{...detectiveConfig,time:'99:00'}));assert.throws(()=>f.call('admin.detective',{...detectiveConfig,story:3}));
    f.call('admin.detective',detectiveConfig);assert.equal(f.call('guest.state').events[0].detective.time,'19:30');assert.throws(()=>f.call('guest.detectiveBoard'));assert.throws(()=>f.call('admin.detective',{action:'prepare',confirm:true}));
    assert.throws(()=>f.call('guest.register',{name:'Old',avatar:'🎅',answers:['a','b','c','d','e'],questionVersion:JSON.stringify(defaultQuestions())}),/Cambió el uso/);
    registerDetective(f,'Ana',['regalo privado','no','hobby','Pista A','Paso'],true);assert.throws(()=>f.call('admin.detective',{...detectiveConfig,clue:2}));
    assert.ok(!JSON.stringify(f.call('guest.state')).includes('Pista A'));
});
test('published board omits owners and private gifts, hides on undo, protects old game endpoints',()=>{
    const f=detectiveFixture();f.call('admin.detective',detectiveConfig);const a=registerDetective(f,'Ana',['regalo privado','no','hobby','Pista A','Paso'],true);registerDetective(f,'Beto',['regalo B','no','hobby','Pista B','Historia B']);
    f.call('admin.manage',{action:'draw'});assert.throws(()=>f.call('admin.detective',{action:'prepare'}));f.call('admin.detective',{action:'prepare',confirm:true});
    assert.throws(()=>f.call('guest.detectiveBoard'));const board=f.call('admin.detectiveBoard');assert.equal(board.cards.length,5);assert.ok(board.cards.every(c=>c.owner));assert.ok(!JSON.stringify(board).includes('regalo privado'));assert.ok(!JSON.stringify(board).includes('private-photo'));assert.equal(new Set(board.people.map(p=>p.color)).size,2);assert.equal(f.call('guest.reveal',{pin:a.pin}).answers.length,3);
    const photo=board.cards.find(c=>c.kind==='photo');assert.throws(()=>f.call('guest.detectivePhoto',{card:photo.id}));assert.throws(()=>f.call('admin.detectivePhoto',{card:photo.id,key:'wrong'}));assert.equal(f.call('admin.detectivePhoto',{card:photo.id}),'data:image/jpeg;base64,AQ==');assert.throws(()=>f.call('guest.detectivePhoto',{card:'private-photo'}));assert.throws(()=>f.call('guest.photo',{photo:'private-photo'}));assert.throws(()=>f.call('admin.detectiveBoard',{key:'wrong'}));assert.ok(f.call('admin.detectiveBoard').cards.every(c=>c.owner));assert.throws(()=>f.call('guest.missionVote'));
    f.call('admin.manage',{action:'undoDraw',confirm:true});assert.throws(()=>f.call('guest.detectiveBoard'));assert.throws(()=>f.call('admin.detectivePhoto',{card:photo.id}));assert.throws(()=>f.call('admin.detectiveBoard'));assert.equal(f.data.rooms[0].events[0].participants[0].childhoodPhoto,'private-photo');
});
test('photo question configurable, stale photo version rejected and disabled upload blocked',()=>{
    const f=detectiveFixture();const photoQuestion={enabled:false,required:true,text:'Otra foto',description:'Descripción',example:'Ejemplo'};f.call('admin.manage',{action:'questions',questions:defaultQuestions(),photoQuestion});assert.deepEqual(f.call('guest.state').events[0].photoQuestion,photoQuestion);assert.throws(()=>f.call('admin.detective',detectiveConfig));const payload={name:'Ana',avatar:'🎅',answers:['a','b','c','d','e'],questionVersion:JSON.stringify(defaultQuestions())};assert.throws(()=>f.call('guest.register',{...payload,photoVersion:'old'}));assert.throws(()=>f.call('guest.register',{...payload,childhoodPhoto:'data:image/jpeg;base64,AQ=='}));assert.match(f.call('guest.register',payload).pin,/^\d{3}$/);
});

test('new events start hidden and publishing is the only step to open registration',()=>{
    const f=fixture();let id=0;globalThis.Utilities={getUuid:()=> 'new-'+(++id)};
    const first=f.call('admin.createEvent',{title:'First',date:'2099-12-25T23:00:00Z'});
    const second=f.call('admin.createEvent',{title:'Second',date:'2099-12-26T23:00:00Z'});
    assert.equal(first.status,'OPEN');assert.equal(first.enabled,false);assert.equal(second.status,'OPEN');
    assert.throws(()=>f.call('guest.register',{event:first.id}),/inscripciones están cerradas/);
    assert.throws(()=>f.call('admin.manage',{event:first.id,action:'enable'}));
    f.call('admin.manage',{action:'disable'});f.call('admin.manage',{event:first.id,action:'enable'});
    assert.throws(()=>f.call('admin.manage',{event:second.id,action:'enable'}));
    assert.equal(f.call('guest.state').events[0].id,first.id);
    f.call('admin.manage',{event:first.id,action:'questions',questions:defaultQuestions(),photoQuestion:{...defaultPhotoQuestion(),enabled:false}});
    f.call('guest.register',{event:first.id,name:'Ana',avatar:'🎅',questionVersion:JSON.stringify(defaultQuestions()),answers:['a','b','c','d','e']});
    f.call('admin.manage',{event:first.id,action:'disable'});
    assert.throws(()=>f.call('guest.register',{event:first.id}),/inscripciones están cerradas/);
    f.call('admin.manage',{event:second.id,action:'enable'});
    assert.equal(f.call('guest.state').events[0].id,second.id);
    assert.equal(f.data.rooms[0].events.find(e=>e.id===first.id).participants.length,1);
});
test('direct draw rejects impossible exclusions without closing registration or assigning recipients',()=>{
    const f=detectiveFixture();f.call('admin.detective',detectiveConfig);registerDetective(f,'Ana',['a','b','c','d','e']);registerDetective(f,'Beto',['a','b','c','d','e']);
    const e=f.data.rooms[0].events[0];const [a,b]=e.participants;a.excludes=[b.id];
    assert.throws(()=>f.call('admin.manage',{action:'draw'}),/No existe un sorteo válido/);
    assert.equal(f.data.rooms[0].events[0].status,'OPEN');assert.ok(f.data.rooms[0].events[0].participants.every(p=>!p.recipient));
    f.call('admin.participant',{action:'exclude',participant:a.id,excludes:[]});
    f.call('admin.manage',{action:'draw'});assert.equal(f.data.rooms[0].events[0].status,'DRAWN');
    assert.throws(()=>f.call('guest.register'),/inscripciones están cerradas/);
    f.call('admin.manage',{action:'undoDraw',confirm:true});registerDetective(f,'Caro',['a','b','c','d','e']);
    assert.equal(f.data.rooms[0].events[0].participants.length,3);
});
test('legacy statuses normalize without discarding data and persist on the next mutation',()=>{
    const f=fixture();const [visible,hidden]=f.data.rooms[0].events;visible.status='LOCKED';hidden.status='DRAFT';
    const expected=JSON.parse(JSON.stringify(f.data));expected.rooms[0].events.forEach(e=>e.status='OPEN');
    const list=f.call('admin.list');assert.deepEqual(list.rooms[0].events.map(e=>[e.status,e.enabled]),[['OPEN',true],['OPEN',false]]);
    assert.equal(f.call('guest.state').events[0].status,'OPEN');
    assert.throws(()=>f.call('admin.manage',{action:'lock'}),/Acción desconocida/);
    assert.throws(()=>f.call('admin.manage',{action:'open'}),/Acción desconocida/);
    f.call('admin.manage',{action:'enable'});assert.deepEqual(f.data,expected);
});

test('enabled photo question rejects missing and blank photographs before persistence',()=>{
    const f=detectiveFixture();const payload={name:'Ana',avatar:'🎅',answers:['a','b','c','d','e'],questionVersion:JSON.stringify(defaultQuestions()),photoVersion:JSON.stringify(defaultPhotoQuestion())};
    for(const childhoodPhoto of [undefined,null,'','   '])assert.throws(()=>f.call('guest.register',{...payload,childhoodPhoto}),/Adjunta la fotografía/);
    assert.equal(f.data.rooms[0].events[0].participants.length,0);
    assert.throws(()=>f.call('guest.register',{...payload,childhoodPhoto:'invalid'}),/Imagen no válida/);
    assert.equal(f.data.rooms[0].events[0].participants.length,0);
    assert.match(f.call('guest.register',{...payload,childhoodPhoto:'data:image/jpeg;base64,AQ=='}).pin,/^\d{3}$/);
    assert.equal(f.data.rooms[0].events[0].participants[0].childhoodPhoto,'private-photo');
});

test('read-only RPC does not acquire a lock even when another execution holds it',()=>{
    const f=fixture();let held=true,acquired=0,released=0;
    globalThis.LockService={getScriptLock:()=>({waitLock(){assert.equal(held,false);held=true;acquired++},releaseLock(){assert.equal(held,true);held=false;released++}})};
    const open=globalThis.SpreadsheetApp.openById;globalThis.SpreadsheetApp.openById=(...args)=>{assert.equal(held,true);return open(...args)};
    globalThis.DriveApp.getFileById=()=>{assert.equal(held,true);return {getBlob:()=>({getContentType:()=> 'image/jpeg',getBytes:()=>[1]})}};
    globalThis.Utilities={base64Encode:()=> 'AQ=='};
    assert.equal(f.call('admin.list').rooms.length,2);
    assert.equal(f.call('admin.photo',{photo:'a'}),'data:image/jpeg;base64,AQ==');
    assert.equal(f.call('guest.photo',{photo:'a'}),'data:image/jpeg;base64,AQ==');
    assert.equal(acquired,0);assert.equal(released,0);assert.equal(held,true);
});
test('writes and reveal attempt counters remain serialized and release on errors',()=>{
    const f=fixture();let held=false;
    globalThis.LockService={getScriptLock:()=>({waitLock(){assert.equal(held,false);held=true},releaseLock(){assert.equal(held,true);held=false}})};
    globalThis.SpreadsheetApp.flush=()=>assert.equal(held,true);
    globalThis.CacheService.getScriptCache=()=>({get:()=>{assert.equal(held,true);return '0'},put:()=>assert.equal(held,true)});
    assert.throws(()=>f.call('guest.reveal',{pin:'999'}),/No encontramos ese código/);assert.equal(held,false);
    f.call('admin.updateEvent',{title:'Cambio',date:'2099-12-25T23:00:00Z'});assert.equal(held,false);assert.equal(f.data.rooms[0].events[0].title,'Cambio');
});

test('unlocked snapshot retries a truncated JSON read without acquiring a lock',()=>{
    const f=fixture();let reads=0,sleeps=0;
    globalThis.LockService={getScriptLock(){throw Error('Unexpected lock')}};
    const open=globalThis.SpreadsheetApp.openById;
    globalThis.SpreadsheetApp.openById=(...args)=>{const book=open(...args);const sheet=book.getSheets()[0];const range=sheet.getRange;sheet.getRange=(...a)=>{const r=range(...a);const values=r.getValues;r.getValues=()=>++reads===1? [['#{']]:values();return r};return {getSheets:()=>[sheet]}};
    globalThis.Utilities={sleep(){sleeps++}};
    assert.equal(f.call('admin.list').rooms.length,2);assert.equal(reads,2);assert.equal(sleeps,1);
});

test('administrator can make the enabled photo question optional',()=>{
    const f=detectiveFixture();
    const photoQuestion={...defaultPhotoQuestion(),required:false};
    f.call('admin.manage',{action:'questions',questions:defaultQuestions(),photoQuestion});
    assert.deepEqual(f.call('guest.state').events[0].photoQuestion,photoQuestion);
    assert.deepEqual(f.call('admin.list').rooms[0].events[0].photoQuestion,photoQuestion);
    const payload={name:'Ana',avatar:'🎅',answers:['a','b','c','d','e'],questionVersion:JSON.stringify(defaultQuestions()),photoVersion:JSON.stringify(photoQuestion)};
    assert.throws(()=>f.call('guest.register',{...payload,photoVersion:JSON.stringify(defaultPhotoQuestion())}),/pregunta de foto cambió/);
    assert.throws(()=>f.call('guest.register',{...payload,childhoodPhoto:'invalid'}),/Imagen no válida/);
    assert.match(f.call('guest.register',payload).pin,/^\d{3}$/);
    assert.equal(f.data.rooms[0].events[0].participants[0].childhoodPhoto,undefined);
});
test('existing photo configuration defaults to required and invalid setting is rejected',()=>{
    const f=detectiveFixture();const {required,...old}=defaultPhotoQuestion();
    f.data.rooms[0].events[0].photoQuestion=old;
    assert.equal(f.call('guest.state').events[0].photoQuestion.required,true);
    assert.throws(()=>f.call('admin.manage',{action:'questions',questions:defaultQuestions(),photoQuestion:{...old,required:'false'}}),/pregunta de foto válida/);
});


test('registration versions survive reordered transport properties and reject real changes',()=>{
    const f=detectiveFixture();f.call('admin.detective',detectiveConfig);
    const config=f.call('guest.state').events[0];
    const payload={name:'Ana',avatar:'🎅',answers:['a','b','c','d','e'],childhoodPhoto:'data:image/jpeg;base64,AQ==',questionVersion:config.questionVersion,photoVersion:config.photoVersion,detectiveVersion:config.detectiveVersion};
    assert.throws(()=>f.call('guest.register',{...payload,questionVersion:JSON.stringify([...config.questions].reverse())}),/formulario cambió/);
    const reorder=v=>Object.fromEntries(Object.entries(v).reverse());
    assert.match(f.call('guest.register',{...payload,questionVersion:JSON.stringify(config.questions.map(reorder)),photoVersion:JSON.stringify(reorder(config.photoQuestion)),detectiveVersion:JSON.stringify(reorder(JSON.parse(config.detectiveVersion)))}).pin,/^\d{3}$/);
});
test('registration can pause without hiding or adding a state, then resume',()=>{
    const f=detectiveFixture();const c=f.call('guest.state').events[0];
    const payload={name:'Ana',avatar:'🎅',answers:['a','b','c','d','e'],childhoodPhoto:'data:image/jpeg;base64,AQ==',questionVersion:c.questionVersion,photoVersion:c.photoVersion,detectiveVersion:c.detectiveVersion};
    assert.throws(()=>f.call('admin.manage',{action:'pauseRegistration',key:'wrong'}));
    f.call('admin.manage',{action:'pauseRegistration'});const paused=f.call('guest.state').events[0];assert.equal(paused.status,'OPEN');assert.equal(paused.enabled,true);assert.equal(paused.registrationPaused,true);assert.throws(()=>f.call('guest.register',payload),/inscripciones están cerradas/);
    f.call('admin.manage',{action:'resumeRegistration'});assert.equal(f.call('guest.state').events[0].registrationPaused,false);assert.match(f.call('guest.register',payload).pin,/^\d{3}$/);
});

test('form editing stays locked after pausing or resuming until all participants are removed',()=>{
    const f=pinFixture();
    for(const action of ['pauseRegistration','resumeRegistration']){
        f.call('admin.manage',{action});
        assert.throws(()=>f.call('admin.manage',{action:'questions',questions:[]}),/Elimina a todos los participantes/);
    }
    f.call('admin.participant',{action:'remove',participant:'p'});
    f.call('admin.manage',{action:'questions',questions:[]});
    assert.deepEqual(f.call('guest.state').events[0].questions,[]);
});


test('agenda supports optional activity details and rejects invalid values',()=>{
 const f=detectiveFixture();f.call('admin.manage',{action:'agenda',agenda:[{time:'20:00',description:'Regalos',detail:'Primera línea\nSegunda línea'},{time:'18:00',description:'Bienvenida'}]});
 const agenda=f.call('guest.state').events[0].agenda;assert.equal(agenda[0].detail,'');assert.equal(agenda[1].detail,'Primera línea\nSegunda línea');
 assert.throws(()=>f.call('admin.manage',{action:'agenda',agenda:[{time:'20:00',description:'Regalos',detail:123}]}));
});
test('detective detail is optional and does not change registration version',()=>{
 const f=detectiveFixture();f.call('admin.detective',detectiveConfig);const before=f.call('guest.state').events[0];assert.ok(before.detective.detail);assert.ok(!('published' in before.detective));
 f.call('admin.detective',{...detectiveConfig,detail:''});const after=f.call('guest.state').events[0];assert.equal(after.detective.detail,'');assert.equal(after.detectiveVersion,before.detectiveVersion);
});

test('individual memory deletion requires authorization, confirmation and event ownership',()=>{
    const f=fixture();const remove={action:'deletePhoto',photo:'a',confirm:true};
    assert.throws(()=>f.call('admin.manage',{...remove,key:'wrong'}));
    assert.throws(()=>f.call('admin.manage',{...remove,confirm:false}));
    assert.throws(()=>f.call('admin.manage',{...remove,photo:'c'}));
    assert.deepEqual(f.data.rooms[0].events[0].photos,['a','b']);assert.equal(f.trashed.size,0);
});
test('individual memory deletion works in all three states and preserves other data',()=>{
    for(const status of ['OPEN','DRAWN','COMPLETED']){
        const f=fixture(),e=f.data.rooms[0].events[0];e.status=status;e.enabled=status!=='COMPLETED';e.participants[0].childhoodPhoto='baby';
        f.call('admin.manage',{action:'deletePhoto',photo:'a',confirm:true});
        assert.deepEqual(f.data.rooms[0].events[0].photos,['b']);assert.deepEqual([...f.trashed],['a']);
        assert.equal(f.data.rooms[0].events[0].participants[0].childhoodPhoto,'baby');assert.deepEqual(f.data.rooms[0].events[1].photos,['c']);
        assert.deepEqual(f.call('guest.state').events[0].photos,['b']);assert.throws(()=>f.call('guest.photo',{photo:'a'}));
    }
});
test('individual memory deletion can retry after Drive failure',()=>{
    const f=fixture(),p={action:'deletePhoto',photo:'a',confirm:true};f.state.fail='a';assert.throws(()=>f.call('admin.manage',p));assert.deepEqual(f.data.rooms[0].events[0].photos,['a','b']);f.state.fail=null;f.call('admin.manage',p);assert.deepEqual(f.data.rooms[0].events[0].photos,['b']);
});


test('guest edits only own answers and retains identity, PIN and photo',()=>{
    const f=detectiveFixture();f.call('admin.detective',detectiveConfig);
    const a=registerDetective(f,'Ana',['a','b','c','d','e']);
    const b=registerDetective(f,'Beto',['f','g','h','i','j']);
    const config=f.call('guest.state').events[0];
    const payload={pin:a.pin,questionVersion:config.questionVersion,photoVersion:config.photoVersion,detectiveVersion:config.detectiveVersion,answers:['new','b','c','d','e'],photoAction:'keep'};
    assert.equal(f.call('guest.ownLetter',{pin:a.pin}).name,'Ana');
    assert.equal(f.call('guest.ownLetter',{pin:a.pin}).childhoodPhoto,'data:image/jpeg;base64,AQ==');
    assert.throws(()=>f.call('guest.updateLetter',{...payload,questionVersion:'old'}));
    assert.throws(()=>f.call('guest.updateLetter',{...payload,photoAction:'remove'}));
    const before=f.data.rooms[0].events[0].participants[0];
    f.call('guest.updateLetter',{...payload,name:'Changed',avatar:'🎄',participant:f.data.rooms[0].events[0].participants[1].id});
    const after=f.data.rooms[0].events[0].participants[0];
    assert.deepEqual(after,{...before,answers:payload.answers});
    assert.deepEqual(f.call('guest.ownLetter',{pin:b.pin}).answers,['f','g','h','i','j']);
    assert.throws(()=>f.call('guest.ownLetter',{pin:'invalid'}));
    f.call('admin.manage',{action:'pauseRegistration'});
    assert.throws(()=>f.call('guest.ownLetter',{pin:a.pin}),/cerradas/);
    assert.throws(()=>f.call('guest.updateLetter',payload),/cerradas/);
    f.call('admin.manage',{action:'resumeRegistration'});
    f.call('admin.manage',{action:'draw'});
    assert.throws(()=>f.call('guest.ownLetter',{pin:a.pin}),/cerradas/);
    assert.throws(()=>f.call('guest.updateLetter',payload),/cerradas/);
});

test('letter PIN attempts are limited and photo replacement preserves the new reference',()=>{
    const f=detectiveFixture();f.call('admin.detective',detectiveConfig);const a=registerDetective(f,'Ana',['a','b','c','d','e']);
    const config=f.call('guest.state').events[0];
    const payload={pin:a.pin,questionVersion:config.questionVersion,photoVersion:config.photoVersion,detectiveVersion:config.detectiveVersion,answers:['a','b','c','d','e'],photoAction:'replace',childhoodPhoto:'data:image/jpeg;base64,AQ=='};
    globalThis.DriveApp.getFolderById=()=>({createFile:()=>({getId:()=> 'replacement'})});
    f.call('guest.updateLetter',payload);
    assert.equal(f.data.rooms[0].events[0].participants[0].childhoodPhoto,'replacement');
    assert.ok(f.trashed.has('private-photo'));
    let count=0;globalThis.CacheService={getScriptCache:()=>({get:()=>String(count),put:(k,v)=>{count=Number(v)}})};
    const wrong=a.pin==='000'?'001':'000';
    for(let i=0;i<15;i++)assert.throws(()=>f.call('guest.ownLetter',{pin:wrong}),/No encontramos/);
    assert.throws(()=>f.call('guest.updateLetter',payload),/Demasiados intentos/);
});
