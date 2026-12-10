import { identifyItemImage } from 'lib/vision.js';
import { decodeImageDataUrl } from 'lib/images.js';
import { consumeUserLimit } from 'lib/security.js';
import { config } from 'hatchable';
export const access='user';
export const methods=['POST'];
export default async function(req,res){
  if(!await consumeUserLimit(req,res,'identify',Math.max(1,Math.min(100,Number(await config.get('identify_daily_limit'))||20))))return;
  let image;
  try{image=decodeImageDataUrl(req.body?.photo_data,5*1024*1024);}
  catch(error){return res.status(400).json({error:error.message||'Upload a valid JPG, PNG or WebP image under 5 MB.'});}
  try{
    const item=await identifyItemImage({mimeType:image.mimeType,base64:image.base64});
    return res.json({identified:true,item});
  }catch(error){
    if(error.hint==='setup_required'||error.status===412)return res.status(412).json({error:'Connect a Google AI provider in Hatchable Setup to enable photo identification.',setup_required:true});
    return res.status(502).json({error:'Photo identification failed. Try another clear image.'});
  }
}
