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



  const { data, error } = await consulta;
  if (error) return falhou(res, error);
  const { data: ocultos, error: erroOcultos } = await supabase.from('videos_ocultos').select('video_id').eq('usuario_id', req.usuario.id);
  if (erroOcultos) return falhou(res, erroOcultos);
  const idsOcultos = new Set(ocultos.map(item => String(item.video_id)));

  const { data: materiasOcultas, error: erroMateriasOcultas } = await supabase
    .from('materias_ocultas')
    .select('materia_id')
    .eq('usuario_id', req.usuario.id);

  if (erroMateriasOcultas) return falhou(res, erroMateriasOcultas);

  const idsMateriasOcultas = new Set(
    materiasOcultas.map(item => String(item.materia_id))
  );

  const visiveis = data.filter(video =>
    !idsOcultos.has(String(video.id)) &&
    !idsMateriasOcultas.has(String(video.materia_id))
  );
  const { data: progresso, error: ep } = await supabase.from('progresso').select('video_id').eq('usuario_id', req.usuario.id);
  if (ep) return falhou(res, ep);
  const vistos = new Set(progresso.map(p => String(p.video_id)));
  const lista = visiveis.map(v => ({...v, assistido: vistos.has(String(v.id))}));
  res.json(lista.filter(v => assistido !== 'true' && assistido !== 'false' || v.assistido === (assistido === 'true')));
});

router.get('/ocultos', async (req, res) => {
  const { data: ocultos, error } = await supabase.from('videos_ocultos').select('video_id').eq('usuario_id', req.usuario.id);
  if (error) return falhou(res, error);
  const ids = ocultos.map(item => item.video_id);
  if (!ids.length) return res.json([]);
  const { data, error: erroVideos } = await supabase.from('videos').select(CAMPOS).in('id', ids).order('criado_em', { ascending: false });
  if (erroVideos) return falhou(res, erroVideos);
  res.json(data);
});

router.get('/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;

  const { data, error } = await supabase.from('videos').select(CAMPOS).eq('id', id).maybeSingle();
  if (error) return falhou(res, error);
  if (!data) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  const {data: visto, error: ep} = await supabase.from('progresso').select('video_id').eq('usuario_id',req.usuario.id).eq('video_id',id).maybeSingle();
  if(ep) return falhou(res,ep);
  res.json({...data,assistido:!!visto});
});

router.post('/ocultos/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;
  const { data: video, error: erroVideo } = await supabase.from('videos').select('id').eq('id', id).maybeSingle();
  if (erroVideo) return falhou(res, erroVideo);
  if (!video) return res.status(404).json({ erro: 'Vídeo não encontrado' });
  const { error } = await supabase.from('videos_ocultos').upsert({ usuario_id: req.usuario.id, video_id: id }, { onConflict: 'usuario_id,video_id' });
  if (error) return falhou(res, error);
  res.json({ id, oculto: true });
});

router.delete('/ocultos/:id', async (req, res) => {
  const id = lerId(req, res);
  if (!id) return;
  const { error } = await supabase.from('videos_ocultos').delete().eq('usuario_id', req.usuario.id).eq('video_id', id);
  if (error) return falhou(res, error);
  res.status(204).end();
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

  const {data: video,error: ev}=await supabase.from('videos').select('id').eq('id',id).maybeSingle();
  if(ev) return falhou(res,ev);
  if(!video) return res.status(404).json({erro:'Vídeo não encontrado'});
  const {data: atual,error: ea}=await supabase.from('progresso').select('video_id').eq('usuario_id',req.usuario.id).eq('video_id',id).maybeSingle();
  if(ea) return falhou(res,ea);
  const valor=typeof req.body?.assistido==='boolean'?req.body.assistido:!atual;
  const q=valor?supabase.from('progresso').upsert({usuario_id:req.usuario.id,video_id:id}):supabase.from('progresso').delete().eq('usuario_id',req.usuario.id).eq('video_id',id);
  const {error}=await q; if(error) return falhou(res,error);
  res.json({id,assistido:valor});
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
