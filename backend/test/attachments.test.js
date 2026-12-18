const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const express=require('express');
const {createAttachmentService,filename,id}=require('../src/services/attachmentService');
const {createAttachmentRouter}=require('../src/routes/attachmentRoutes');
const {AppError,mapErrorToHttp,sendError}=require('../src/utils/apiResponse');
const AUTH={user:{user_id:7},active_role:{role_id:9}};
const PDF=Buffer.from('%PDF-1.4\nexample\n%%EOF');
function fixture(root,opts={}){
 const calls=[];
 const pool={request(){const params={};return {
  input(k,t,v){params[k]=v;return this;},output(){return this;},
  async query(query){calls.push({query,params});
   if(query.includes('system_settings'))return {recordset:[{setting_key:'ALLOWED_FILE_EXT',setting_value:'pdf,png,docx'},{setting_key:'MAX_FILE_SIZE_MB',setting_value:opts.mb??20}]};
   if(query.includes('fn_document_attachments'))return {recordset:opts.rows||[]};
   if(query.includes('JOIN dbo.fn_visible_documents'))return {recordset:opts.binding===false?[]:[{attachment_id:5}]};
   throw Error('Unhandled query');
  },
  async execute(proc){calls.push({proc,params});
   if(proc==='dbo.sp_get_document_detail'){if(opts.hidden)throw Object.assign(Error('hidden'),{number:50404});return {recordsets:[[{document_id:1}]]};}
   if(proc==='dbo.sp_write_audit')return {};
   if(proc==='dbo.sp_add_attachment'){if(opts.uploadError)throw opts.uploadError;return {output:{attachment_id:5}};}
   if(proc==='dbo.sp_get_attachment_for_download'){if(opts.noDownload)throw Object.assign(Error('denied'),{number:50403});return {recordset:[{attachment_id:5,document_id:1,original_name:'sample.pdf',storage_path:opts.downloadPath}]};}
   throw Error('Unhandled proc '+proc);
  }
 };}};
 return {service:createAttachmentService({getPool:async()=>pool,root:()=>root}),calls};
}
async function sandbox(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'qlvhxh-files-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return root;}
const uploadArgs={auth:AUTH,documentId:'1',query:{filename:'sample.pdf'},contentType:'application/pdf',ip:'127.0.0.1'};
test('rejects malformed IDs, paths, controls and unsupported extensions',()=>{
 for(const x of ['0','1x','2147483648',{},['1']])assert.throws(()=>id(x));
 for(const n of ['../x.pdf','C:\\x.pdf','x.pdf\r\nHeader:x','a..pdf','x.exe','x.pdf.'])assert.throws(()=>filename(n));
});
test('upload validates content, stores random private name and binds SQL identity',async t=>{
 const root=await sandbox(t);const {service,calls}=fixture(root);
 const p=await service.prepareUpload({...uploadArgs,query:{...uploadArgs.query,user_id:'99',role_id:'2'}});
 const row=await service.upload(p,PDF);assert.equal(row.attachment_id,5);assert.equal(row.storage_path,undefined);
 const files=await fs.readdir(root);assert.equal(files.length,1);assert.notEqual(files[0],'sample.pdf');assert.deepEqual(await fs.readFile(path.join(root,files[0])),PDF);
 const sql=calls.find(c=>c.proc==='dbo.sp_add_attachment');assert.equal(sql.params.user_id,7);assert.equal(sql.params.role_id,9);assert.equal(sql.params.sha256.length,64);assert.equal(sql.params.size_bytes,PDF.length);
});
test('hidden documents fail before file creation',async t=>{
 const root=await sandbox(t);const {service}=fixture(root,{hidden:true});
 await assert.rejects(service.prepareUpload(uploadArgs),e=>e.number===50404);assert.deepEqual(await fs.readdir(root),[]);
});
test('validates configured size, MIME, empty and spoofed content',async t=>{
 const root=await sandbox(t);const {service}=fixture(root,{mb:0.00001});
 await assert.rejects(service.prepareUpload({...uploadArgs,contentType:'image/png'}),e=>e.status===415);
 const p=await service.prepareUpload(uploadArgs);
 await assert.rejects(service.upload(p,PDF),e=>e.status===413);
 const normal=fixture(root).service;const n=await normal.prepareUpload(uploadArgs);
 await assert.rejects(normal.upload(n,Buffer.alloc(0)),e=>e.status===400);
 await assert.rejects(normal.upload(n,Buffer.from('not a PDF')),e=>e.status===400);
 assert.deepEqual(await fs.readdir(root),[]);
});
test('known SQL rejection removes the just-written file',async t=>{
 const root=await sandbox(t);const {service}=fixture(root,{uploadError:Object.assign(Error('denied'),{number:50403})});
 const p=await service.prepareUpload(uploadArgs);await assert.rejects(service.upload(p,PDF),e=>e.number===50403);assert.deepEqual(await fs.readdir(root),[]);
});
test('ambiguous database timeout retains private bytes for reconciliation',async t=>{
 const root=await sandbox(t);const {service}=fixture(root,{uploadError:Object.assign(Error('timeout'),{code:'ETIMEOUT'})});
 const p=await service.prepareUpload(uploadArgs);await assert.rejects(service.upload(p,PDF));assert.equal((await fs.readdir(root)).length,1);
});
test('listing whitelists metadata and records VIEW through procedure',async t=>{
 const root=await sandbox(t);const {service,calls}=fixture(root,{rows:[{attachment_id:5,original_name:'sample.pdf',storage_path:'secret',stored_name:'secret',sha256:'secret',can_download:false}]});
 const r=await service.list(uploadArgs);assert.deepEqual(r.items,[{attachment_id:5,original_name:'sample.pdf',can_download:false}]);assert.ok(calls.some(c=>c.proc==='dbo.sp_get_document_detail'));
});
test('nested resource mismatch returns 404 and never downloads',async t=>{
 const root=await sandbox(t);const {service,calls}=fixture(root,{binding:false});
 await assert.rejects(service.download({...uploadArgs,attachmentId:'5'}),e=>e.status===404);assert.ok(!calls.some(c=>c.proc==='dbo.sp_get_attachment_for_download'));assert.ok(calls.some(c=>c.proc==='dbo.sp_write_audit'));
});
test('visible document with denied download propagates SQL 50403',async t=>{
 const root=await sandbox(t);const {service}=fixture(root,{noDownload:true});await assert.rejects(service.download({...uploadArgs,attachmentId:'5'}),e=>e.number===50403);
});
test('blocks database paths and symlinks escaping the private root',async t=>{
 const root=await sandbox(t);const outside=await sandbox(t);const f=path.join(outside,'outside.pdf');await fs.writeFile(f,PDF);
 const {service}=fixture(root,{downloadPath:f});await assert.rejects(service.download({...uploadArgs,attachmentId:'5'}),e=>e.status===403);
 const link = path.join(root, 'outside-link');
await fs.symlink(outside, link, 'junction');

const linked = fixture(root, {
  downloadPath: path.join(link, 'outside.pdf')
}).service;

await assert.rejects(
  linked.download({ ...uploadArgs, attachmentId: '5' }),
  e => e.status === 403
);
});
test('download opens only an authorized regular file in private storage',async t=>{
 const root=await sandbox(t);const f=path.join(root,'private.pdf');await fs.writeFile(f,PDF);const {service}=fixture(root,{downloadPath:f});
 const download=await service.download({...uploadArgs,attachmentId:'5'});assert.deepEqual(await download.handle.readFile(),PDF);await download.handle.close();
});
test('HTTP route requires auth, rejects oversized input, uploads and streams attachment',async t=>{
 const root=await sandbox(t);const f=path.join(root,'existing.pdf');await fs.writeFile(f,PDF);
 const {service}=fixture(root,{downloadPath:f,mb:0.0001});
 const app=express();app.use('/api/documents',createAttachmentRouter({service,authenticate(req,res,next){if(req.get('authorization')!=='Bearer test')return next(new AppError(401,'UNAUTHORIZED','Login'));req.auth=AUTH;next();}}));
 app.use((e,req,res,next)=>{const m=mapErrorToHttp(e);sendError(res,m.status,m.code,m.message,m.sqlError);});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const base=`http://127.0.0.1:${server.address().port}/api/documents/1/attachments`;
 assert.equal((await fetch(base)).status,401);
 const headers={Authorization:'Bearer test','Content-Type':'application/pdf'};
 assert.equal((await fetch(base+'?filename=sample.pdf',{method:'POST',headers,body:Buffer.alloc(200)})).status,413);
 const up=await fetch(base+'?filename=sample.pdf',{method:'POST',headers,body:PDF});assert.equal(up.status,201);assert.equal((await up.json()).data.storage_path,undefined);
 const down=await fetch(base+'/5',{headers:{Authorization:'Bearer test'}});assert.equal(down.status,200);assert.match(down.headers.get('content-disposition'),/^attachment;/);assert.equal(down.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await down.arrayBuffer()),PDF);
});
