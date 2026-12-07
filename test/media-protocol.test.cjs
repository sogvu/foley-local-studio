'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {byteRange,serveMedia}=require('../src/media-protocol.cjs');
test('media ranges support ordinary seeks, suffixes, EOF and reject malformed requests',()=>{
 assert.deepEqual(byteRange('bytes=3-6',10),{start:3,end:6});
 assert.deepEqual(byteRange('bytes=7-',10),{start:7,end:9});
 assert.deepEqual(byteRange('bytes=-4',10),{start:6,end:9});
 assert.deepEqual(byteRange('bytes=8-999',10),{start:8,end:9});
 for(const header of ['bytes=10-','bytes=4-2','bytes=-0','bytes=0-1,3-4','garbage'])assert.equal(byteRange(header,10),false);
});
test('local media returns actual 206 byte content and a safe 416 response',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'foley-range-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'test.mp4');await fs.writeFile(file,Buffer.from('0123456789'));
 const partial=await serveMedia(new Request('https://local.test',{headers:{Range:'bytes=3-6'}}),file);
 assert.equal(partial.status,206);assert.equal(partial.headers.get('Content-Range'),'bytes 3-6/10');assert.equal(partial.headers.get('Content-Length'),'4');assert.equal(await partial.text(),'3456');
 const full=await serveMedia(new Request('https://local.test'),file);assert.equal(full.status,200);assert.equal(await full.text(),'0123456789');
 const invalid=await serveMedia(new Request('https://local.test',{headers:{Range:'bytes=99-'}}),file);assert.equal(invalid.status,416);assert.equal(invalid.headers.get('Content-Range'),'bytes */10');
 const missing=await serveMedia(new Request('https://local.test'),path.join(dir,'missing'));assert.equal(missing.status,404);assert.ok(!(await missing.text()).includes(dir));
});
