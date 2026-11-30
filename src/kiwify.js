const crypto = require('crypto');
const db = require('./db');

const produto = () => process.env.KIWIFY_PRODUCT_ID || '';
const tokenWebhook = () => process.env.KIWIFY_WEBHOOK_TOKEN || '';

function dataValida(valor) {
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isFinite(data.getTime()) ? data : null;
}

function adicionarMes(data) {
  const resultado = new Date(data);
  const dia = resultado.getUTCDate();
  resultado.setUTCDate(1);
  resultado.setUTCMonth(resultado.getUTCMonth() + 1);
  const ultimoDia = new Date(Date.UTC(
    resultado.getUTCFullYear(),
    resultado.getUTCMonth() + 1,
    0
  )).getUTCDate();
  resultado.setUTCDate(Math.min(dia, ultimoDia));
  return resultado;
}

function validadeDoPagamento(pedido) {
  const acesso = pedido.Subscription?.customer_access?.access_until;
  const validadeInformada = dataValida(acesso);

  return validadeInformada
    ? validadeInformada.toISOString()
    : null;
}

function idAssinatura(pedido) {
  return String(
    pedido.Subscription?.id || pedido.subscription_id || ''
  ).trim();
}

function tokenRastreamento(pedido) {
  const rastreio = pedido.TrackingParameters || {};
  const cliente = pedido.Customer || {};
  const valor = rastreio.sck || cliente.sck || pedido.sck || '';
  return typeof valor === 'string' &&
    /^[0-9a-f-]{36}$/i.test(valor) ? valor : '';
}

async function checkout(req, res) {
  let url;

  try {
    url = new URL(process.env.KIWIFY_CHECKOUT_URL || '');

    if (
      url.protocol !== 'https:' ||
      !['kiwify.app', 'checkout.kiwify.com.br', 'pay.kiwify.com.br'].includes(url.hostname)
    ) {
      return res.status(503).json({
        erro: 'Checkout Kiwify não configurado corretamente'
      });
    }
  } catch {
    return res.status(503).json({
      erro: 'Checkout Kiwify não configurado'
    });
  }

  const token = crypto.randomUUID();
  const { error } = await db.from('checkout_intencoes').insert({
    token,
    usuario_id: req.usuario.id,
    expira: new Date(Date.now() + 86400000).toISOString()
  });

  if (error) {
    console.error('Kiwify checkout: falha ao registrar intenção');
    return res.status(500).json({ erro: 'Erro ao iniciar compra' });
  }

  url.searchParams.set('sck', token);
  return res.json({ url: url.href });
}

async function webhook(req, res) {
  const segredo = tokenWebhook();
  const idProdutoConfigurado = produto();

  if (!segredo || !idProdutoConfigurado) return res.sendStatus(503);
  if (!Buffer.isBuffer(req.body)) return res.sendStatus(400);

  const assinatura = String(req.query.signature || '');

  if (!/^[a-f0-9]{40}$/i.test(assinatura)) {
    return res.sendStatus(401);
  }

  const esperada = crypto.createHmac('sha1', segredo)
    .update(req.body)
    .digest();

  const recebida = Buffer.from(assinatura, 'hex');

  if (
    recebida.length !== esperada.length ||
    !crypto.timingSafeEqual(recebida, esperada)
  ) {
    return res.sendStatus(401);
  }

  let pedido;

  try {
    pedido = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.sendStatus(400);
  }

  console.log('[Kiwify webhook] campos', JSON.stringify({
    evento: String(pedido.webhook_event_type || '').toLowerCase(),
    status: String(pedido.order_status || '').toLowerCase(),
    produtoRecebido: String(pedido.Product?.product_id || pedido.product_id || '').trim(),
    produtoConfigurado: String(idProdutoConfigurado).trim(),
    produtoCorresponde: String(pedido.Product?.product_id || pedido.product_id || '').trim() === String(idProdutoConfigurado).trim(),
    temIdAssinatura: Boolean(pedido.Subscription?.id || pedido.subscription_id),
    temIdPedido: Boolean(pedido.order_id),
    temTokenRastreamento: Boolean(pedido.TrackingParameters?.sck || pedido.Customer?.sck || pedido.sck),
    temValidadeAcesso: Boolean(pedido.Subscription?.customer_access?.access_until)
  }));
  const idProduto = String(
    pedido.Product?.product_id || pedido.product_id || ''
  );

  if (idProduto !== idProdutoConfigurado) return res.sendStatus(200);

  const evento = String(pedido.webhook_event_type || '').toLowerCase();
  const status = String(pedido.order_status || '').toLowerCase();
  const assinaturaId = idAssinatura(pedido);
  const pedidoId = String(pedido.order_id || '').trim();

  if (!assinaturaId) return res.sendStatus(200);

  let acao;

  if (evento === 'order_refunded' || status === 'refunded') {
    acao = 'reembolso';
  } else if (
    ['chargeback', 'order_chargeback'].includes(evento) ||
    ['chargedback', 'chargeback'].includes(status)
  ) {
    acao = 'chargeback';
  } else if (
    ['subscription_canceled', 'subscription_cancelled'].includes(evento)
  ) {
    acao = 'cancelamento';
  } else if (
    status === 'paid' &&
    ['order_approved', 'subscription_renewed'].includes(evento)
  ) {
    acao = 'pagamento';
  } else {
    return res.sendStatus(200);
  }

  if (['pagamento', 'reembolso', 'chargeback'].includes(acao) && !pedidoId) {
    return res.sendStatus(200);
  }

  let validade = null;

  if (acao === 'pagamento') {
    validade = validadeDoPagamento(pedido);

    if (!validade) {
      console.error('Kiwify webhook: validade do pagamento não confirmada');
      return res.sendStatus(200);
    }
  }

  let usuarioId = null;
  let intencaoToken = null;

  const { data: existente, error: erroBusca } = await db
    .from('kiwify_assinaturas')
    .select('usuario_id')
    .eq('assinatura_id', assinaturaId)
    .maybeSingle();

  if (erroBusca) {
    console.error('Kiwify webhook: falha ao consultar assinatura');
    return res.sendStatus(500);
  }

  if (existente?.usuario_id) {
    usuarioId = existente.usuario_id;
  } else if (acao === 'pagamento') {
    const token = tokenRastreamento(pedido);

    if (!token) return res.sendStatus(200);

    const { data: intencao, error: erroIntencao } = await db
      .from('checkout_intencoes')
      .select('usuario_id')
      .eq('token', token)
      .gte('expira', new Date().toISOString())
      .maybeSingle();

    if (erroIntencao) {
      console.error('Kiwify webhook: falha ao consultar intenção');
      return res.sendStatus(500);
    }

    if (!intencao?.usuario_id) return res.sendStatus(200);

    usuarioId = intencao.usuario_id;
    intencaoToken = token;
  } else {
    // Não há associação segura para uma assinatura ainda desconhecida.
    return res.sendStatus(200);
  }

  const chaveEvento = `${evento}:${pedidoId || assinaturaId}`;

  const { error: erroRpc } = await db.rpc('processar_evento_kiwify', {
    p_evento_id: chaveEvento,
    p_acao: acao,
    p_assinatura_id: assinaturaId,
    p_pedido_id: pedidoId || null,
    p_usuario_id: usuarioId,
    p_validade: validade
  });

  if (erroRpc) {
    console.error(
      'Kiwify webhook: falha ao processar evento',
      erroRpc.code || 'erro'
    );
    return res.sendStatus(500);
  }

  if (intencaoToken) {
    const { error: erroLimpeza } = await db
      .from('checkout_intencoes')
      .delete()
      .eq('token', intencaoToken);

    if (erroLimpeza) {
      console.error('Kiwify webhook: limpeza de intenção pendente');
    }
  }

  return res.sendStatus(200);
}

module.exports = { checkout, webhook };