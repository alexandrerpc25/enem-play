const express = require('express');
const supabase = require('../db');
const { falhou, lerId } = require('../erros');
const { extrairIdDoYoutube } = require('../youtube');

const router = express.Router();

// já traz o nome e a cor da matéria junto
const CAMPOS = '*, materias(id, nome, cor)';

router.get('/', async (req, res) => {
  const { materia, busca, assistido } = req.query;

  let consulta = supabase.from('videos').select(CAMPOS).order('criado_em', { ascending: false });

  if (materia) {
    const materiaId = Number(materia);
    if (!Number.isInteger(materiaId)) {
      return res.status(400).json({ erro: 'O filtro "materia" precisa ser o id da matéria' });
    }
    consulta = consulta.eq('materia_id', materiaId);
  }

  if (busca) {
    // tira vírgula e parênteses pra não quebrar o filtro do Supabase
    const termo = busca.replace(/[,()%]/g, ' ').trim();
    consulta = consulta.or(`titulo.ilike.%${termo}%,assunto.ilike.%${termo}%`);
  }

  if (assistido === 'true' || assistido === 'false') {
    consulta = consulta.eq('assistido', assistido === 'true');
  }

  const { data, error } = await consulta;
  if (error) return falhou(res, error);
  res.json(data);
});

router.get('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { data, error } = await supabase.from('videos').select(CAMPOS).eq('id', id).maybeSingle();
  if (error) return falhou(res, error);
  if (!data) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  res.json(data);
});

router.post('/', async (req, res) => {
  const { titulo, url, canal, assunto, materia_id } = req.body;

  if (!titulo || !titulo.trim()) return res.status(400).json({ erro: 'O título é obrigatório' });
  if (!materia_id) return res.status(400).json({ erro: 'Escolha uma matéria' });

  const youtubeId = extrairIdDoYoutube(url);
  if (!youtubeId) {
    return res.status(400).json({ erro: 'Link do YouTube inválido' });
  }

  const { data: materia, error: erroMateria } = await supabase
    .from('materias').select('id').eq('id', materia_id).maybeSingle();
  if (erroMateria) return falhou(res, erroMateria);
  if (!materia) return res.status(400).json({ erro: 'Essa matéria não existe' });

  const { data, error } = await supabase
    .from('videos')
    .insert({
      titulo: titulo.trim(),
      youtube_id: youtubeId,
      canal: canal?.trim() || null,
      assunto: assunto?.trim() || null,
      materia_id
    })
    .select(CAMPOS)
    .single();

  if (error) {
    if (error.code === '23505') return res.status(409).json({ erro: 'Esse vídeo já foi cadastrado' });
    return falhou(res, error);
  }
  res.status(201).json(data);
});

// o link do vídeo não muda na edição, só os dados em volta
router.put('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { titulo, canal, assunto, materia_id } = req.body;

  if (!titulo || !titulo.trim()) return res.status(400).json({ erro: 'O título é obrigatório' });
  if (!materia_id) return res.status(400).json({ erro: 'Escolha uma matéria' });

  const { data: materia, error: erroMateria } = await supabase
    .from('materias').select('id').eq('id', materia_id).maybeSingle();
  if (erroMateria) return falhou(res, erroMateria);
  if (!materia) return res.status(400).json({ erro: 'Essa matéria não existe' });

  const { data, error } = await supabase
    .from('videos')
    .update({
      titulo: titulo.trim(),
      canal: canal?.trim() || null,
      assunto: assunto?.trim() || null,
      materia_id
    })
    .eq('id', id)
    .select(CAMPOS)
    .maybeSingle();

  if (error) return falhou(res, error);
  if (!data) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  res.json(data);
});

// marca/desmarca como assistido. Se mandar { "assistido": true } usa o valor, senão inverte.
router.patch('/:id/assistido', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { data: atual, error: erroBusca } = await supabase
    .from('videos').select('assistido').eq('id', id).maybeSingle();
  if (erroBusca) return falhou(res, erroBusca);
  if (!atual) return res.status(404).json({ erro: 'Vídeo não encontrado' });

  const novoValor = typeof req.body?.assistido === 'boolean' ? req.body.assistido : !atual.assistido;

  const { data, error } = await supabase
    .from('videos')
    .update({ assistido: novoValor })
    .eq('id', id)
    .select(CAMPOS)
    .single();

  if (error) return falhou(res, error);
  res.json(data);
});

router.delete('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { data, error } = await supabase.from('videos').delete().eq('id', id).select();
  if (error) return falhou(res, error);
  if (data.length === 0) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  res.status(204).end();
});

module.exports = router;
