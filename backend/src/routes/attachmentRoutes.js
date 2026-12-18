const express=require('express');
const {pipeline}=require('node:stream/promises');
const {requireAuth}=require('../middleware/authMiddleware');
const {sendSuccess,AppError}=require('../utils/apiResponse');
const {createAttachmentService}=require('../services/attachmentService');
function createAttachmentRouter({service=createAttachmentService(),authenticate=requireAuth}={}) {
  const router=express.Router();
  const args=req=>({auth:req.auth,documentId:req.params.documentId,attachmentId:req.params.attachmentId,ip:req.ip});
  router.get('/:documentId/attachments',authenticate,async(req,res,next)=>{
    try{return sendSuccess(res,await service.list(args(req)));}catch(e){next(e);}
  });
  router.post('/:documentId/attachments',authenticate,async(req,res,next)=>{
    try {
      const prepared=await service.prepareUpload({...args(req),query:req.query,contentType:req.get('content-type')});
      // One raw binary file per request, parsed only after authentication/visibility.
      express.raw({type:()=>true,limit:prepared.limit,inflate:false})(req,res,async(error)=>{
        if(error) return next(new AppError(error.status===413?413:400,error.status===413?'PAYLOAD_TOO_LARGE':'BAD_REQUEST','Không thể nhận tệp hoặc dung lượng vượt giới hạn.'));
        try {return sendSuccess(res,await service.upload(prepared,req.body),201);}catch(e){next(e);}
      });
    }catch(e){next(e);}
  });
  router.get('/:documentId/attachments/:attachmentId',authenticate,async(req,res,next)=>{
    let file;
    try {
      file=await service.download(args(req));
      res.set({'Content-Type':'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Disposition':`attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}`});
      await pipeline(file.handle.createReadStream(),res);
    } catch(e){if(res.headersSent || res.destroyed){if(!res.destroyed) res.destroy();}else next(e);}
    finally {if(file) await file.handle.close().catch(()=>{});}
  });
  return router;
}
module.exports={createAttachmentRouter};
