const express=require('express');
const db=require('./db');
const router=express.Router();
async function autenticar(req,res,next){
  const token=req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return res.status(401).json({erro:'Entre na sua conta'});
  const {data,error}=await db.auth.getUser(token);
  if(error||!data.user)return res.status(401).json({erro:'Sessão inválida'});
  req.usuario=data.user;
  const {data:admin,error:ea}=await db.from('administradores').select('usuario_id').eq('usuario_id',data.user.id).maybeSingle();
  if(ea)return res.status(503).json({erro:'Não foi possível verificar permissões'});
  req.admin=!!admin; next();
}
function protegerEdicao(req,res,next){
  const rotaPessoal = /^\/(?:videos\/)?ocult[oa]s\/\d+$/.test(req.path);
  if(req.method==='GET'||req.admin||(req.method==='PATCH'&&/^\/\d+\/assistido$/.test(req.path))||((req.method==='POST'||req.method==='DELETE')&&rotaPessoal))return next();
  res.status(403).json({erro:'Apenas administradores podem modificar conteúdos'});
}
router.get('/config',(req,res)=>{
 const key=process.env.SUPABASE_PUBLIC_KEY||'';let ok=key.startsWith('sb_publishable_');
 try{ok=ok||JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon';}catch{}
 if(!ok||key===process.env.SUPABASE_KEY)return res.status(503).json({erro:'Configure uma chave pública válida'});
 res.json({url:process.env.SUPABASE_URL,key,google:process.env.GOOGLE_LOGIN==='true'});
});
router.get('/admin',autenticar,async(req,res)=>{
 if(!req.admin)return res.status(403).json({erro:'Acesso restrito'});
 const results=await Promise.all(['videos','materias','progresso','acessos_premium'].map(t=>db.from(t).select('*',{count:'exact',head:true})));
 if(results.some(r=>r.error))return res.status(503).json({erro:'Erro ao consultar indicadores'});
 res.json(Object.fromEntries(['videos','materias','conclusoes','compras'].map((k,i)=>[k,results[i].count])));
});
router.get('/perfil',autenticar,async(req,res)=>{
  const usuarioId=req.usuario.id;
  const {data,error}=await db.from('acessos_premium').select('validade')
    .eq('usuario_id',usuarioId).eq('revogado',false)
    .gt('validade',new Date().toISOString()).limit(1);
  if(error)return res.status(503).json({erro:'Erro ao consultar plano'});

  const {count,error:erroProgresso}=await db.from('progresso')
    .select('video_id',{count:'exact',head:true})
    .eq('usuario_id',usuarioId);
  if(erroProgresso)return res.status(503).json({erro:'Erro ao consultar pontos'});

  res.json({
    nome:req.usuario.user_metadata?.nome||req.usuario.email,
    admin:req.admin,
    premium:!!data.length,
    loja:!!(process.env.SHOPIFY_VARIANT_ID || process.env.KIWIFY_CHECKOUT_URL),
    videosAssistidos:count||0,
    pontos:(count||0)*10
  });
});
module.exports={router,autenticar,protegerEdicao};
