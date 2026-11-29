let auth, perfil={};
async function iniciarConta(){
 const config=await fetch('/api/conta/config').then(r=>r.json());
 if(!config.key)throw Error('Configure SUPABASE_PUBLIC_KEY no servidor');
 auth=window.supabase.createClient(config.url,config.key);
 const el=id=>document.getElementById(id);
 const msg=t=>el('login-msg').textContent=t;
 const email=()=>el('email').value.trim(), password=()=>el('senha').value;
 const redirect=location.origin+'/';
 async function executar(fn){try{const {error}=await fn();if(error)throw error;}catch(e){msg(e.message);}}
 el('login-form').onsubmit=e=>{e.preventDefault();executar(()=>auth.auth.signInWithPassword({email:email(),password:password()}));};
 el('cadastro').onclick=()=>{if(!el('login-form').reportValidity())return;executar(async()=>{const r=await auth.auth.signUp({email:email(),password:password(),options:{data:{nome:el('nome').value},emailRedirectTo:redirect}});if(!r.error)msg('Confira seu e-mail para confirmar a conta.');return r;});};
 el('recuperar').onclick=()=>{if(!el('email').reportValidity())return;executar(async()=>{const r=await auth.auth.resetPasswordForEmail(email(),{redirectTo:redirect});if(!r.error)msg('Se a conta existir, confira seu e-mail.');return r;});};
 el('google').hidden=!config.google;el('google').onclick=()=>executar(()=>auth.auth.signInWithOAuth({provider:'google',options:{redirectTo:redirect}}));
 el('sair').onclick=async()=>{await auth.auth.signOut();location.reload();};
 el('premium').onclick=async()=>{try{if(perfil.premium){const p=await api('/premium');alert(p.resumo);}else{const c=await api('/checkout',{method:'POST'});location.assign(c.url);}}catch(e){avisar(e.message,true);}};
 let recovery=false;
 async function mostrar(session){
  el('login-area').hidden=!!session&&!recovery;el('estudos').hidden=!session||recovery;el('conta-acoes').hidden=!session||recovery;
  for(const id of ['busca','btn-novo-video','btn-materias','btn-meu-video'])el(id).hidden=true;
  if(!session||recovery){el('conta-status').textContent='';return;}
  perfil=await api('/conta/perfil');el('conta-status').textContent=`Ol?, ${perfil.nome} | ${perfil.premium?'Premium':'Free'}${perfil.admin?' | Administra??o':''} | ? ${perfil.pontos||0} pontos`;
  el('busca').hidden=false;el('btn-novo-video').hidden=!perfil.admin;el('btn-materias').hidden=!perfil.admin;el('btn-meu-video').hidden=false;
  el('btn-materias-pessoais').hidden=!!perfil.admin;el('premium').hidden=!perfil.premium&&!perfil.loja;el('premium').textContent=perfil.premium?'Meu relatório Premium':'Comprar acesso Premium';
  el('admin-painel').hidden=!perfil.admin;
  if(perfil.admin){const a=await api('/conta/admin');el('admin-painel').textContent=`Administração • ${a.videos} vídeos • ${a.materias} matérias • ${a.conclusoes} conclusões • ${a.compras} compras registradas`;}
  await carregarMaterias();await carregarVideos();
 }
 auth.auth.onAuthStateChange((event,session)=>{setTimeout(async()=>{try{if(event==='PASSWORD_RECOVERY'){recovery=true;await mostrar(session);const senha=prompt('Nova senha (mínimo 8 caracteres)');if(!senha||senha.length<8){await auth.auth.signOut();recovery=false;location.reload();return;}const {error}=await auth.auth.updateUser({password:senha});if(error)throw error;recovery=false;}if(['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT','PASSWORD_RECOVERY'].includes(event))await mostrar(session);}catch(e){msg(e.message);avisar(e.message,true);}},0);});
}
