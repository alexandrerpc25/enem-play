const express = require('express');
const supabase = require('../db');
const { falhou, lerId } = require('../erros');

const router = express.Router();

router.get('/', async (req, res) => {
  const { data, error } = await supabase.from('materias').select('*').order('nome');
  if (error) return falhou(res, error);
  res.json(data);
});

router.get('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { data, error } = await supabase.from('materias').select('*').eq('id', id).maybeSingle();
  if (error) return falhou(res, error);
  if (!data) return res.status(404).json({ erro: 'Matéria não encontrada' });
  res.json(data);
});

router.post('/', async (req, res) => {
  const nome = (req.body.nome || '').trim();
  const cor = req.body.cor || '#3b82f6';

  if (!nome) return res.status(400).json({ erro: 'O nome da matéria é obrigatório' });
  if (!/^#[0-9a-fA-F]{6}$/.test(cor)) {
    return res.status(400).json({ erro: 'A cor precisa estar no formato #rrggbb' });
  }

  const { data, error } = await supabase.from('materias').insert({ nome, cor }).select().single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ erro: 'Já existe uma matéria com esse nome' });
    return falhou(res, error);
  }
  res.status(201).json(data);
});

router.put('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const nome = (req.body.nome || '').trim();
  const cor = req.body.cor || '#3b82f6';

  if (!nome) return res.status(400).json({ erro: 'O nome da matéria é obrigatório' });
  if (!/^#[0-9a-fA-F]{6}$/.test(cor)) {
    return res.status(400).json({ erro: 'A cor precisa estar no formato #rrggbb' });
  }

  const { data, error } = await supabase
    .from('materias')
    .update({ nome, cor })
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === '23505') return res.status(409).json({ erro: 'Já existe uma matéria com esse nome' });
    return falhou(res, error);
  }
  if (!data) return res.status(404).json({ erro: 'Matéria não encontrada' });
  res.json(data);
});

router.delete('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  // não deixa apagar matéria que ainda tem vídeo
  const { count, error: erroContagem } = await supabase
    .from('videos')
    .select('id', { count: 'exact', head: true })
    .eq('materia_id', id);
  if (erroContagem) return falhou(res, erroContagem);

  if (count > 0) {
    return res.status(409).json({
      erro: `Não dá pra excluir: essa matéria tem ${count} vídeo(s) cadastrado(s)`
    });
  }

  const { data, error } = await supabase.from('materias').delete().eq('id', id).select();
  if (error) return falhou(res, error);
  if (data.length === 0) return res.status(404).json({ erro: 'Matéria não encontrada' });
  res.status(204).end();
});

module.exports = router;
