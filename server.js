require('dotenv').config();

const express = require('express');
const path = require('path');

const app = express();

const conta = require('./src/conta');
const loja = require('./src/loja');
const kiwify = require('./src/kiwify');
app.post('/api/webhooks/shopify', express.raw({type:'application/json',limit:'1mb'}), loja.webhook);
app.post('/api/webhooks/kiwify',
  (req, res, next) => {
    console.log('[Kiwify webhook] recebido', JSON.stringify({
      horario: new Date().toISOString(),
      contentType: req.get('content-type') || '',
      assinaturaPresente: typeof req.query.signature === 'string'
    }));

    res.on('finish', () => {
      console.log('[Kiwify webhook] resposta', JSON.stringify({
        horario: new Date().toISOString(),
        status: res.statusCode
      }));
    });

    next();
  },
  express.raw({type:'application/json',limit:'1mb'}),
  kiwify.webhook
);
app.use(express.json({limit:'32kb'}));
app.use('/api/conta', conta.router);
app.post('/api/checkout', conta.autenticar, (req,res) => process.env.KIWIFY_CHECKOUT_URL ? kiwify.checkout(req,res) : loja.checkout(req,res));
app.get('/api/premium', conta.autenticar, loja.premium);
app.get('/vendor/supabase.js', (req,res)=>res.sendFile(path.join(__dirname,'node_modules/@supabase/supabase-js/dist/umd/supabase.js')));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/materias', conta.autenticar, conta.protegerEdicao, require('./src/rotas/materias'));
app.use('/api/videos', conta.autenticar, conta.protegerEdicao, require('./src/rotas/videos'));
app.use('/api/meus-videos', conta.autenticar, require('./src/rotas/meus-videos'));

// qualquer outra coisa que comece com /api
app.use('/api', (req, res) => {
  res.status(404).json({ erro: 'Rota não encontrada' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'O corpo da requisição não é um JSON válido' });
  }
  console.error(err);
  res.status(500).json({ erro: 'Erro interno do servidor' });
});

const porta = process.env.PORT || 3000;
app.listen(porta, () => {
  console.log(`Servidor rodando em http://localhost:${porta}`);
});
