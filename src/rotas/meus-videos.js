const express = require('express');
const supabase = require('../db');
const { falhou, lerId } = require('../erros');
const { extrairIdDoYoutube } = require('../youtube');

const router = express.Router();
const CAMPOS = '*, materias(id, nome, cor)';

router.get('/', async (req, res) => {
  const usuarioId = req.usuario.id;
  const { data, error } = await supabase
    .from('videos_pessoais')
    .select(CAMPOS)
    .eq('usuario_id', usuarioId)
    .order('criado_em', { ascending: false });

  if (error) return falhou(res, error);

  const { data: progresso, error: erroProgresso } = await supabase
    .from('progresso_videos_pessoais')
    .select('video_id')
    .eq('usuario_id', usuarioId);

  if (erroProgresso) return falhou(res, erroProgresso);

  const vistos = new Set(progresso.map(item => String(item.video_id)));
  res.json(data.map(video => ({
    ...video,
    assistido: vistos.has(String(video.id))
  })));
});

router.post('/', async (req, res) => {
  const { titulo, url, canal, assunto, materia_id } = req.body;
  if (typeof titulo !== 'string' || !titulo.trim()) {
    return res.status(400).json({ erro: 'O titulo e obrigatorio' });
  }
  if (!materia_id || !Number.isInteger(Number(materia_id))) {
    return res.status(400).json({ erro: 'Escolha uma materia valida' });
  }

  const youtubeId = extrairIdDoYoutube(url);
  if (!youtubeId) {
    return res.status(400).json({ erro: 'Link do YouTube invalido' });
  }

  const { data: materia, error: erroMateria } = await supabase
    .from('materias')
    .select('id')
    .eq('id', Number(materia_id))
    .maybeSingle();

  if (erroMateria) return falhou(res, erroMateria);
  if (!materia) return res.status(400).json({ erro: 'Materia nao encontrada' });

  const { data, error } = await supabase
    .from('videos_pessoais')
    .insert({
      usuario_id: req.usuario.id,
      titulo: titulo.trim(),
      youtube_id: youtubeId,
      canal: typeof canal === 'string' ? canal.trim() || null : null,
      assunto: typeof assunto === 'string' ? assunto.trim() || null : null,
      materia_id: Number(materia_id)
    })
    .select(CAMPOS)
    .single();

  if (error) {
    if (error.code === '23505') {
      return res.status(409).json({ erro: 'Voce ja cadastrou esse video na sua conta' });
    }
    return falhou(res, error);
  }

  res.status(201).json({ ...data, assistido: false });
});

router.patch('/:id/assistido', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const usuarioId = req.usuario.id;
  const { data: video, error: erroVideo } = await supabase
    .from('videos_pessoais')
    .select('id')
    .eq('id', id)
    .eq('usuario_id', usuarioId)
    .maybeSingle();

  if (erroVideo) return falhou(res, erroVideo);
  if (!video) return res.status(404).json({ erro: 'Video pessoal nao encontrado' });

  const { data: atual, error: erroAtual } = await supabase
    .from('progresso_videos_pessoais')
    .select('video_id')
    .eq('usuario_id', usuarioId)
    .eq('video_id', id)
    .maybeSingle();

  if (erroAtual) return falhou(res, erroAtual);

  const valor = typeof req.body?.assistido === 'boolean'
    ? req.body.assistido
    : !atual;

  const consulta = valor
    ? supabase.from('progresso_videos_pessoais').upsert(
        { usuario_id: usuarioId, video_id: id },
        { onConflict: 'usuario_id,video_id' }
      )
    : supabase.from('progresso_videos_pessoais').delete()
        .eq('usuario_id', usuarioId).eq('video_id', id);

  const { error } = await consulta;
  if (error) return falhou(res, error);
  res.json({ id, assistido: valor });
});

router.delete('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { data, error } = await supabase
    .from('videos_pessoais')
    .delete()
    .eq('id', id)
    .eq('usuario_id', req.usuario.id)
    .select('id');

  if (error) return falhou(res, error);
  if (!data.length) {
    return res.status(404).json({ erro: 'Video pessoal nao encontrado' });
  }
  res.status(204).end();
});

module.exports = router;