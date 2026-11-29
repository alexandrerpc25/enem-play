const express = require('express');
const supabase = require('../db');
const { falhou, lerId } = require('../erros');

const router = express.Router();

router.get('/', async (req, res) => {
  const { data, error } = await supabase.from('materias').select('*').order('nome');
  if (error) return falhou(res, error);

  const { data: ocultas, error: erroOcultas } = await supabase
    .from('materias_ocultas')
    .select('materia_id')
    .eq('usuario_id', req.usuario.id);

  if (erroOcultas) return falhou(res, erroOcultas);

  const idsOcultos = new Set(ocultas.map(item => String(item.materia_id)));
  res.json(data.filter(m => !idsOcultos.has(String(m.id))));
});

router.get('/ocultas', async (req, res) => {
  const { data, error } = await supabase
    .from('materias_ocultas')
    .select('materia_id')
    .eq('usuario_id', req.usuario.id);

  if (error) return falhou(res, error);

  const ids = data.map(item => item.materia_id);
  if (!ids.length) return res.json([]);

  const { data: lista, error: erroLista } = await supabase
    .from('materias')
    .select('*')
    .in('id', ids)
    .order('nome');

  if (erroLista) return falhou(res, erroLista);
  res.json(lista);
});

router.post('/ocultas/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { data: materia, error: erroMateria } = await supabase
    .from('materias')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (erroMateria) return falhou(res, erroMateria);
  if (!materia) return res.status(404).json({ erro: 'Matéria não encontrada' });

  const { error } = await supabase
    .from('materias_ocultas')
    .upsert(
      { usuario_id: req.usuario.id, materia_id: id },
      { onConflict: 'usuario_id,materia_id' }
    );

  if (error) return falhou(res, error);
  res.json({ id, oculto: true });
});

router.delete('/ocultas/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { error } = await supabase
    .from('materias_ocultas')
    .delete()
    .eq('usuario_id', req.usuario.id)
    .eq('materia_id', id);

  if (error) return falhou(res, error);
  res.status(204).end();
});

router.get('/catalogo', async (req, res) => {
  if (!req.admin) return res.status(403).json({ erro: 'Apenas administradores' });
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
  const { count: countGlobais, error: erroContagem } = await supabase
    .from('videos')
    .select('id', { count: 'exact', head: true })
    .eq('materia_id', id);
  if (erroContagem) return falhou(res, erroContagem);

  const { count: countPessoais, error: erroPessoais } = await supabase
    .from('videos_pessoais')
    .select('id', { count: 'exact', head: true })
    .eq('materia_id', id);
  if (erroPessoais) return falhou(res, erroPessoais);

  const totalGlobais = countGlobais || 0;
  const totalPessoais = countPessoais || 0;

  if (totalGlobais + totalPessoais > 0) {
    return res.status(409).json({
      erro: `Nao e possivel excluir: existem ${totalGlobais} video(s) do catalogo e ${totalPessoais} video(s) pessoal(is) vinculados a esta materia`
    });
  }
  const { data, error } = await supabase.from('materias').delete().eq('id', id).select();
  if (error) return falhou(res, error);
  if (data.length === 0) return res.status(404).json({ erro: 'Matéria não encontrada' });
  res.status(204).end();
});

module.exports = router;
