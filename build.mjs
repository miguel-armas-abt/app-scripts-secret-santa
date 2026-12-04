import {build} from 'esbuild';
import fs from 'node:fs';
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist');
await build({entryPoints:['src/main/index.ts'],bundle:true,outfile:'dist/bundle.js',target:'es2020',format:'iife',globalName:'App'});
for(const file of fs.readdirSync('src/web')) fs.copyFileSync('src/web/'+file,'dist/'+file);
for(const file of ['main.gs','appsscript.json']) fs.copyFileSync('src/'+file,'dist/'+file);
