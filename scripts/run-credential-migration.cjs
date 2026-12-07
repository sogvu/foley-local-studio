'use strict';
const {spawn}=require('node:child_process'),path=require('node:path');let input='';
process.stdin.setEncoding('utf8');process.stdin.on('data',p=>{input+=p;if(input.length>2000)process.exit(1);});
process.stdin.on('end',()=>{const exe=path.join(process.env.TEMP,'FoleyLocalStudio-20261204/.cache/electron-runtime/electron.exe'),env={...process.env};delete env.ELECTRON_RUN_AS_NODE;try{env.FOLEY_EPIDEMIC_KEY=JSON.parse(input.trim()).key;env.FOLEY_CONFIGURE_LOCAL_EP='1';}catch{console.error('Invalid input');process.exit(1);}
const child=spawn(exe,[path.join(__dirname,'migrate-local-credentials.cjs')],{env,stdio:['pipe','pipe','pipe'],windowsHide:true});child.stdin.end();input='';delete env.FOLEY_EPIDEMIC_KEY;child.stdout.pipe(process.stdout);child.stderr.pipe(process.stderr);child.on('error',()=>{console.error('Could not launch credential helper');process.exitCode=1;});child.on('close',code=>process.exitCode=code||0);});
