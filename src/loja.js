const crypto=require('crypto');const db=require('./db');
const shop=()=>process.env.SHOPIFY_SHOP||'';
const variant=()=>process.env.SHOPIFY_VARIANT_ID||'';
const ready=()=>/^[a-z0-9-]+\.myshopify\.com$/.test(shop())&&/^\d+$/.test(variant())&&!!process.env.SHOPIFY_WEBHOOK_SECRET;
async function checkout(req,res){
 if(!ready())return res.status(503).json({erro:'Loja ainda não configurada'});
 const token=crypto.randomUUID();const {error}=await db.from('checkout_intencoes').insert({token,usuario_id:req.usuario.id,expira:new Date(Date.now()+86400000).toISOString()});
 if(error)return res.status(500).json({erro:'Erro ao iniciar compra'});
 const url=new URL(`https://${shop()}/cart/${variant()}:1`);url.searchParams.set('attributes[enem_token]',token);res.json({url:url.href});
}
async function webhook(req,res){
 if(!ready())return res.sendStatus(503);
 if(!Buffer.isBuffer(req.body))return res.sendStatus(400);
 const expected=crypto.createHmac('sha256',process.env.SHOPIFY_WEBHOOK_SECRET).update(req.body).digest();
 const actual=Buffer.from(req.get('x-shopify-hmac-sha256')||'','base64');
 if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected)||req.get('x-shopify-shop-domain')!==shop())return res.sendStatus(401);
 let order;try{order=JSON.parse(req.body.toString());}catch{return res.sendStatus(400);}
 const topic=req.get('x-shopify-topic');let result;
 if(topic==='orders/cancelled'||topic==='refunds/create'){
  const id=topic==='refunds/create'?order.order_id:order.id;if(!id)return res.sendStatus(400);
  result=await db.rpc('revogar_pedido',{p_pedido:String(id)});
 }else if(topic==='orders/paid'){
  if(order.test&&! (process.env.SHOPIFY_ALLOW_TEST==='true'))return res.sendStatus(200);
  if(order.financial_status!=='paid'||order.cancelled_at||!order.line_items?.some(l=>String(l.variant_id)===variant()&&l.quantity>0))return res.sendStatus(200);
  const token=order.note_attributes?.find(a=>a.name==='enem_token')?.value;
  if(!/^[0-9a-f-]{36}$/i.test(token||'')||!order.id)return res.sendStatus(200);
  result=await db.rpc('liberar_pedido',{p_pedido:String(order.id),p_token:token,p_pago:new Date().toISOString()});
 }else return res.sendStatus(200);
 if(result.error){console.error('Webhook DB',result.error.code);return res.sendStatus(500);}res.sendStatus(200);
}
async function premium(req,res){
 const {data,error}=await db.from('acessos_premium').select('validade').eq('usuario_id',req.usuario.id).eq('revogado',false).gt('validade',new Date().toISOString()).limit(1);
 if(error)return res.sendStatus(503);if(!data.length)return res.status(403).json({erro:'Acesso Premium necessário'});
 const {data: rows,error:ep}=await db.from('progresso').select('videos(materias(nome))').eq('usuario_id',req.usuario.id);if(ep)return res.sendStatus(503);
 const counts={};for(const r of rows){const m=r.videos?.materias?.nome||'Outras';counts[m]=(counts[m]||0)+1;}
 res.json({resumo:'Videoaulas concluídas por matéria: '+(Object.entries(counts).map(([m,n])=>`${m}: ${n}`).join(' | ')||'nenhuma')});
}
module.exports={checkout,webhook,premium};
