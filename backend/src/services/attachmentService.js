const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID, createHash } = require('node:crypto');
const { getPool, sql } = require('../config/db');
const { AppError } = require('../utils/apiResponse');

const TYPES = {
  pdf: ['application/pdf', '255044462d'],
  png: ['image/png', '89504e470d0a1a0a'],
  jpg: ['image/jpeg', 'ffd8ff'], jpeg: ['image/jpeg', 'ffd8ff'],
  zip: ['application/zip', '504b0304'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '504b0304'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '504b0304'],
  doc: ['application/msword', 'd0cf11e0a1b11ae1'],
  xls: ['application/vnd.ms-excel', 'd0cf11e0a1b11ae1'],
};
const MAX_BYTES = 20 * 1048576; // Existing attachments table also enforces 20 MiB.
function invalid(message) { throw new AppError(400, 'BAD_REQUEST', message, 50400); }
function id(value, label = 'Mã') {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > 2147483647) invalid(`${label} không hợp lệ.`);
  return Number(value);
}
function text(value, max, label) {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > max || /[\x00-\x1f\x7f]/.test(value)) invalid(`${label} không hợp lệ.`);
  return value.trim() || null;
}
function filename(value) {
  const name = text(value, 255, 'Tên tệp');
  if (!name || /[\\/:*?"<>|]/.test(name) || name.includes('..') || /[. ]$/.test(name)) invalid('Tên tệp không hợp lệ.');
  const ext = path.extname(name).slice(1).toLowerCase();
  if (!TYPES[ext]) invalid('Loại tệp không được hỗ trợ.');
  return { name, ext, mime: TYPES[ext][0] };
}
function metadata(row) {
  const keys = ['attachment_id','document_id','version_id','version_no','attachment_kind','original_name','mime_type','file_ext','size_bytes','description','uploaded_by','uploaded_by_name','uploaded_at','can_download'];
  return Object.fromEntries(keys.filter(k => row[k] !== undefined).map(k => [k,row[k]]));
}
function createAttachmentService(options = {}) {
  const poolProvider = options.getPool || getPool;
  const rootProvider = options.root || (() => process.env.ATTACHMENT_STORAGE_ROOT || path.resolve(__dirname, '../../storage/attachments'));
  function request(pool, auth) {
    return pool.request().input('user_id', sql.Int, auth.user.user_id).input('role_id', sql.Int, auth.active_role.role_id);
  }
  async function visible(pool, auth, documentId, ip) {
    // Procedure is the authoritative visibility check and records VIEW / ACCESS_DENIED.
    return request(pool,auth).input('document_id', sql.Int, documentId).input('ip_address',sql.VarChar(45),ip || null).execute('dbo.sp_get_document_detail');
  }
  async function prepareUpload({auth,documentId,query,contentType,ip}) {
    const doc = id(documentId,'Mã văn bản');
    const file = filename(query.filename);
    const version = query.version_id == null ? null : id(query.version_id,'Mã phiên bản');
    const kind = query.attachment_kind == null ? 'ATTACH' : query.attachment_kind;
    if (!['MAIN','APPENDIX','ATTACH'].includes(kind)) invalid('Loại đính kèm không hợp lệ.');
    const description = text(query.description,300,'Mô tả');
    const mime = (contentType || '').split(';')[0].trim().toLowerCase();
    if (mime !== file.mime && mime !== 'application/octet-stream') throw new AppError(415,'UNSUPPORTED_MEDIA_TYPE','Content-Type không khớp loại tệp.');
    const pool = await poolProvider();
    await visible(pool,auth,doc,ip);
    const settings = await pool.request().query("SELECT setting_key, setting_value FROM dbo.system_settings WHERE setting_key IN ('ALLOWED_FILE_EXT','MAX_FILE_SIZE_MB')");
    const values = Object.fromEntries((settings.recordset || []).map(r=>[r.setting_key,r.setting_value]));
    const allowed = String(values.ALLOWED_FILE_EXT || 'pdf').split(',').map(s=>s.trim().toLowerCase());
    if (!allowed.includes(file.ext)) invalid('Loại tệp không được cấu hình cho phép.');
    const mb = values.MAX_FILE_SIZE_MB == null ? 20 : Number(values.MAX_FILE_SIZE_MB);
    if (!Number.isFinite(mb) || mb <= 0) throw new AppError(500,'INTERNAL_ERROR','Cấu hình giới hạn tệp không hợp lệ.');
    return {auth,doc,file,version,kind,description,ip,pool,limit:Math.min(MAX_BYTES,Math.floor(mb * 1048576))};
  }
  async function upload(prepared, buffer) {
    const {auth,doc,file,version,kind,description,ip,pool,limit} = prepared;
    if (!Buffer.isBuffer(buffer) || !buffer.length) invalid('Tệp rỗng hoặc body không hợp lệ.');
    if (buffer.length > limit) throw new AppError(413,'PAYLOAD_TOO_LARGE','Tệp vượt giới hạn dung lượng.');
    const sig = Buffer.from(TYPES[file.ext][1],'hex');
    if (buffer.length < sig.length || !buffer.subarray(0,sig.length).equals(sig)) invalid('Chữ ký tệp không khớp phần mở rộng.');
    const root = path.resolve(rootProvider());
    await fs.mkdir(root,{recursive:true});
    const stored = `${randomUUID()}.${file.ext}`;
    const destination = path.join(root,stored);
    if (destination.length > 400) throw new AppError(500,'INTERNAL_ERROR','Cấu hình thư mục lưu tệp quá dài.');
    let created = false; let databaseAttempted = false;
    try {
      const handle=await fs.open(destination,'wx',0o600); created=true;
      try {await handle.writeFile(buffer);} finally {await handle.close();}
      databaseAttempted=true;
      const result = await request(pool,auth)
        .input('document_id',sql.Int,doc).input('version_id',sql.Int,version)
        .input('original_name',sql.NVarChar(255),file.name).input('stored_name',sql.VarChar(100),stored)
        .input('storage_path',sql.NVarChar(400),destination).input('mime_type',sql.VarChar(100),file.mime)
        .input('size_bytes',sql.BigInt,buffer.length).input('sha256',sql.Char(64),createHash('sha256').update(buffer).digest('hex'))
        .input('attachment_kind',sql.VarChar(10),kind).input('description',sql.NVarChar(300),description)
        .input('ip_address',sql.VarChar(45),ip || null).output('attachment_id',sql.Int)
        .execute('dbo.sp_add_attachment');
      // Do not run another fallible query after commit, or delete a committed file.
      return {attachment_id:result.output.attachment_id,document_id:doc,original_name:file.name,mime_type:file.mime,size_bytes:buffer.length,attachment_kind:kind};
    } catch(error) {
      const sqlNumber=error.number ?? error.originalError?.info?.number;
      const rejected=Number.isInteger(sqlNumber) && sqlNumber>=50400 && sqlNumber<=50409;
      if (created && (!databaseAttempted || rejected)) {
        try { await fs.unlink(destination); }
        catch(cleanup) { if(cleanup.code !== 'ENOENT') console.error('Attachment cleanup failed; reconcile private storage before retrying.'); }
      }
      if(created && databaseAttempted && !rejected) console.error("Attachment database outcome uncertain; reconcile private storage and metadata before retrying.");
      throw error;
    }
  }
  async function list({auth,documentId,ip}) {
    const doc = id(documentId,'Mã văn bản'); const pool=await poolProvider();
    await visible(pool,auth,doc,ip);
    const r=await request(pool,auth).input('document_id',sql.Int,doc).query('SELECT * FROM dbo.fn_document_attachments(@user_id, @role_id, @document_id) ORDER BY uploaded_at DESC, attachment_id DESC');
    return {items:(r.recordset || []).map(metadata)};
  }
  async function download({auth,documentId,attachmentId,ip}) {
    const doc=id(documentId,'Mã văn bản'); const att=id(attachmentId,'Mã tệp'); const pool=await poolProvider();
    // Enforce nested resource binding before the procedure can log DOWNLOAD.
    const binding=await request(pool,auth).input('document_id',sql.Int,doc).input('attachment_id',sql.Int,att)
      .query('SELECT a.attachment_id FROM dbo.attachments a JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id=a.document_id WHERE a.document_id=@document_id AND a.attachment_id=@attachment_id AND a.is_deleted=0');
    if (!binding.recordset?.length) {
      await request(pool,auth).input('action',sql.VarChar(20),'ACCESS_DENIED').input('entity_type',sql.VarChar(12),'DOCUMENT').input('entity_id',sql.Int,doc).input('detail',sql.NVarChar(sql.MAX),'{"op":"DOWNLOAD","reason":"not_found_or_not_visible"}').input('ip_address',sql.VarChar(45),ip || null).execute('dbo.sp_write_audit');
      throw new AppError(404,'NOT_FOUND','Không tìm thấy tệp đính kèm.',50404);
    }
    const r=await request(pool,auth).input('attachment_id',sql.Int,att).input('ip_address',sql.VarChar(45),ip || null).execute('dbo.sp_get_attachment_for_download');
    const row=r.recordset?.[0];
    if(!row || row.document_id !== doc) throw new AppError(404,'NOT_FOUND','Không tìm thấy tệp đính kèm.',50404);
    const name=filename(row.original_name);
    const root=await fs.realpath(path.resolve(rootProvider()));
    let actual;
    try { actual=await fs.realpath(row.storage_path); }
    catch(e) { if(e.code==='ENOENT') throw new AppError(404,'NOT_FOUND','Tệp nội dung không còn khả dụng.',50404); throw e; }
    const relative=path.relative(root,actual);
    if(!relative || relative==='..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new AppError(403,'FORBIDDEN','Đường dẫn tệp không hợp lệ.',50403);
    const handle=await fs.open(actual,'r');
    try { const stat=await handle.stat(); if(!stat.isFile()) throw new AppError(404,'NOT_FOUND','Không tìm thấy tệp nội dung.',50404); }
    catch(e){await handle.close();throw e;}
    return {handle,name:name.name};
  }
  return {prepareUpload,upload,list,download};
}
module.exports={createAttachmentService,id,filename,MAX_BYTES};
