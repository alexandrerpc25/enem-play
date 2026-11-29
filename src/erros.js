// Trata os erros que o Supabase devolve
function falhou(res, error) {
  // 23505 = violação de unique, 23503 = violação de chave estrangeira
  if (error.code === '23505') {
    return res.status(409).json({ erro: 'Esse registro já existe' });
  }
  if (error.code === '23503') {
    return res.status(409).json({ erro: 'Esse registro está ligado a outros dados' });
  }
  console.error(error);
  return res.status(500).json({ erro: 'Erro ao acessar o banco de dados' });
}

// Lê o :id da rota. Se não for um número, já responde 400 e devolve null.
function lerId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ erro: 'O id precisa ser um número inteiro positivo' });
    return null;
  }
  return id;
}

module.exports = { falhou, lerId };
