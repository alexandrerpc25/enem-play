# ENEM Play 2.0 — versão de testes

Evolução do ZIP original. Mantém catálogo, busca, player e CRUD administrativo. Adiciona autenticação Supabase, progresso por aluno e compra avulsa de 30 dias de um relatório Premium. Não é um sistema comercial homologado. Não publique na mesma branch/instância da apresentação sem testar.

## 1. Banco separado
Crie um novo projeto Supabase para testes (preferível). Execute `sql/schema.sql` **somente em banco novo**, depois `sql/migracao_v2.sql`. Se usar banco existente, faça backup e execute apenas a migração; a coluna antiga `videos.assistido` permanece, mas deixa de representar progresso individual. Não é possível atribuir os registros antigos a pessoas. A migração cria tabelas com RLS e acesso exclusivo do servidor; nenhum usuário pode se promover a administrador.

## 2. Variáveis
Copie `.env.example` para `.env` com `Copy-Item .env.example .env`. Preencha SUPABASE_URL (somente https://...supabase.co), SUPABASE_KEY (service_role ou secret), SUPABASE_PUBLIC_KEY (anon ou publishable). Nunca copie chave privada para campo público. Node 22 ou superior. Execute `npm.cmd install` e `npm.cmd start`; abra http://localhost:3000. Em Linux use npm sem .cmd.

## 3. Auth
Em Authentication > URL Configuration configure Site URL com URL do ambiente (Render ou localhost) e Redirect URLs com URLs exatas autorizadas. Habilite email e confirmação. Configure SMTP próprio antes de lançamento. Para Google configure o provedor em Supabase e as credenciais no Google Cloud, seguindo https://supabase.com/docs/guides/auth/social-login/auth-google ; depois GOOGLE_LOGIN=true. Sem isso o botão fica oculto. Cadastre uma conta e confirme email. Para promover SOMENTE sua conta, no SQL Editor execute (substitua email):

```sql
insert into public.administradores(usuario_id)
select id from auth.users where email='seu@email.com' and email_confirmed_at is not null
on conflict do nothing;
```
Saia e entre. Administrador pode cadastrar, editar e excluir vídeos e gerenciar matérias. O painel exibe contagens de vídeos, matérias, conclusões e compras registradas (não receita nem assinantes ativos).

## 4. Render
Crie branch e Web Service separados. Build `npm install`, Start `npm start`, Node 22+. Configure as três chaves anteriores no Environment, não configure PORT. Configure URL do Render também no Auth. Não envie .env ao GitHub.

## 5. Shopify (opcional, desligado sem configuração)
Crie produto digital de acesso ao relatório de progresso por 30 dias, sem frete, compra avulsa. Defina preço na loja (exemplo R$19,90). Não cobre acesso aos vídeos incorporados. Obtenha ID numérico da variante, domínio loja.myshopify.com e configure webhooks HTTPS de pedidos pagos (orders/paid), pedidos cancelados (orders/cancelled) e reembolsos (refunds/create) para `https://SEU-SITE/api/webhooks/shopify`. Use a chave de assinatura correspondente ao mecanismo que criou os webhooks (segredo do app ou assinatura indicada na administração). Configure SHOPIFY_SHOP, SHOPIFY_VARIANT_ID, SHOPIFY_WEBHOOK_SECRET no Render. Não adicione https ao domínio. Para teste controlado somente, SHOPIFY_ALLOW_TEST=true; nunca deixe habilitado em produção.

O checkout usa cart permalink com atributo enem_token aleatório de uso único e validade de 24h. O webhook verifica assinatura HMAC no corpo bruto, domínio, status e variante. A transação SQL impede duplicidade e revoga em cancelamento ou qualquer reembolso, inclusive parcial. Compras com token ausente/expirado exigem atendimento manual. A validade de 30 dias começa no processamento do evento; compras adicionais não acumulam automaticamente. Não há renovação automática, conciliação periódica, painel financeiro ou cobrança por cartão dentro da aplicação. Configure monitoramento e conciliação antes de vender; teste também descontos, contestação, eventos fora de ordem e pedidos sem token. O usuário retorna ao ENEM Play e atualiza a página para ver Premium. Documentação: https://shopify.dev/docs/apps/build/checkout/create-cart-permalinks e https://shopify.dev/docs/apps/build/webhooks/verify-deliveries .

## 6. Testes obrigatórios
- Cadastrar dois alunos, confirmar email, testar login/logout e recuperação; verificar que progresso de A não aparece em B.
- Como aluno, POST/PUT/DELETE devem retornar 403; sem token, 401. Como administrador, testar CRUD.
- Verificar que /api/conta/config só contém chave pública e /api/premium retorna 403 sem compra.
- Realizar pedido de teste na Shopify, confirmar token em atributos do pedido e entrega de webhook; repetir webhook e verificar uma única liberação. Testar cancelamento/reembolso e expiração.
- Testar vídeo e filtros, celulares, autenticação Google se habilitada.
- `requests.http` original é referência das rotas; agora incluir Authorization: Bearer TOKEN_DO_ALUNO nos testes, sem salvar tokens reais no repositório.

Antes de venda: termos, privacidade/LGPD (inclusive menores), exclusão de conta, suporte, política de reembolso, limites/rate limiting, auditoria de segurança, backups, e-mail transacional, reconciliação financeira. Simulados, IA, redações, assinaturas recorrentes e painel de gestão de usuários não foram implementados nesta etapa. Validação local realizada: sintaxe JS; dependências e integrações reais não testadas neste ambiente.
