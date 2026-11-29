// ---------- estado da tela ----------
let materias = [];
let catalogoMaterias = [];
let materiasOcultas = [];
let videos = [];
let videosOcultos = [];
let materiaSelecionada = '';
let textoBusca = '';
let videoEmEdicao = null; // guarda o vídeo quando o formulário está editando
let modoVideoPessoal = false;

const $ = (id) => document.getElementById(id);

// ---------- conversa com a API ----------
async function api(rota, opcoes = {}) {
  const resposta = await fetch('/api' + rota, {
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer '+(await auth.auth.getSession()).data.session?.access_token },
    ...opcoes
  });

  if (resposta.status === 204) return null;

  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro || 'Algo deu errado');
  return dados;
}

function avisar(mensagem, ruim = false) {
  const aviso = $('aviso');
  aviso.textContent = mensagem;
  aviso.className = ruim ? 'aviso ruim' : 'aviso';
  aviso.hidden = false;
  clearTimeout(avisar.timer);
  avisar.timer = setTimeout(() => (aviso.hidden = true), 3000);
}

// evita que um título com < ou > vire HTML
function escapar(texto) {
  const div = document.createElement('div');
  div.textContent = texto ?? '';
  return div.innerHTML;
}

// ---------- carregar dados ----------
async function carregarMaterias() {
  materias = await api('/materias');
  catalogoMaterias = perfil.admin ? await api('/materias/catalogo') : [];
  materiasOcultas = perfil.admin ? [] : await api('/materias/ocultas');
  desenharFiltros();
  desenharSelectDeMaterias();
  desenharListaDeMaterias();
  desenharListaMateriasOcultas();
}

async function carregarVideos() {
  const params = new URLSearchParams();
  if (materiaSelecionada) params.set('materia', materiaSelecionada);
  if (textoBusca) params.set('busca', textoBusca);

  try {
    const globais = await api('/videos?' + params.toString());
    let pessoais = [];

    try {
      pessoais = await api('/meus-videos');
    } catch (erroPessoal) {
      console.warn('Vídeos pessoais indisponíveis; catálogo global mantido.', erroPessoal.message);
    }

    const idsMateriasVisiveis = new Set(materias.map(m => String(m.id)));

    pessoais = pessoais.filter(v =>
      idsMateriasVisiveis.has(String(v.materia_id)) &&
      (!materiaSelecionada || String(v.materia_id) === String(materiaSelecionada)) &&
      (!textoBusca || `${v.titulo || ''} ${v.assunto || ''}`.toLocaleLowerCase()
        .includes(textoBusca.toLocaleLowerCase()))
    );

    videos = [
      ...globais.map(v => ({ ...v, origem: 'global' })),
      ...pessoais.map(v => ({ ...v, origem: 'pessoal' }))
    ];
    desenharVideos();
  } catch (erro) {
    avisar(erro.message, true);
  }
}

async function carregarVideosOcultos() {
  try {
    videosOcultos = await api('/videos/ocultos');
    desenharVideosOcultos();
  } catch (erro) { avisar(erro.message, true); }
}

function desenharVideosOcultos() {
  const lista = $('lista-videos-ocultos');
  if (!videosOcultos.length) { lista.innerHTML = '<p class="vazio">Você não tem vídeos ocultados.</p>'; return; }
  lista.innerHTML = videosOcultos.map(v => `<article class="item-oculto"><span>${escapar(v.titulo)}</span><button class="btn" data-restaurar-video="${v.id}">Restaurar</button></article>`).join('');
}

// ---------- desenhar na tela ----------
function desenharFiltros() {
  const chips = [`<button class="chip ${materiaSelecionada === '' ? 'ativo' : ''}" data-materia="">Todas</button>`];

  for (const m of materias) {
    const ativo = String(m.id) === String(materiaSelecionada) ? 'ativo' : '';
    chips.push(
      `<button class="chip ${ativo}" style="--cor:${m.cor}" data-materia="${m.id}">${escapar(m.nome)}</button>`
    );
  }
  $('filtros').innerHTML = chips.join('');
}

function desenharVideos() {
  const total = videos.length;
  $('resumo').textContent = total === 1 ? '1 vídeo encontrado' : `${total} vídeos encontrados`;

  if (total === 0) {
    $('lista-videos').innerHTML = '<p class="vazio">Nenhum vídeo por aqui ainda. Que tal cadastrar o primeiro?</p>';
    return;
  }

  $('lista-videos').innerHTML = videos.map((v) => `
    <article class="card ${v.assistido ? 'assistido' : ''}" data-id="${v.id}" data-origem="${v.origem || 'global'}">
      <div class="miniatura" data-acao="assistir">
        <img src="https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg" alt="" loading="lazy">
        <span class="play">▶</span>
        <span class="etiqueta" style="background:${v.materias.cor}">${escapar(v.materias.nome)}</span>
      </div>
      <div class="card-corpo">
        <h3>${escapar(v.titulo)}</h3>
        ${v.assunto ? `<small>${escapar(v.assunto)}</small>` : ''}
        ${v.canal ? `<small>${escapar(v.canal)}</small>` : ''}
      </div>
      <div class="card-acoes">
        <button data-acao="assistido">${v.assistido ? '✓ Assistido' : 'Marcar visto'}</button>
        ${v.origem === 'pessoal'
          ? '<button data-acao="excluir" class="excluir">Excluir meu vídeo</button>'
          : '<button data-acao="ocultar">Ocultar da minha lista</button>'}
        ${perfil.admin && v.origem !== 'pessoal' ? '<button data-acao="editar">Editar</button><button data-acao="excluir" class="excluir">Excluir</button>' : ''}
      </div>
    </article>
  `).join('');
}

function desenharSelectDeMaterias() {
  const fonte = modoVideoPessoal ? materias : catalogoMaterias;
  $('campo-materia').innerHTML =
    '<option value="">Escolha...</option>' +
    fonte.map((m) => `<option value="${m.id}">${escapar(m.nome)}</option>`).join('');
}

function desenharListaDeMaterias() {
  $('lista-materias').innerHTML = catalogoMaterias.map((m) => `
    <li>
      <span class="bolinha" style="background:${m.cor}"></span>
      <span class="nome">${escapar(m.nome)}</span>
      <button data-excluir-materia="${m.id}">Excluir</button>
    </li>
  `).join('');
}

function desenharListaMateriasOcultas() {
  const visiveis = $('lista-materias-pessoais');
  const ocultas = $('lista-materias-ocultas');
  if (!visiveis || !ocultas) return;

  visiveis.innerHTML = materias.length
    ? materias.map(m => `<li><span class="nome">${escapar(m.nome)}</span><button class="btn" data-ocultar-materia="${m.id}">Ocultar</button></li>`).join('')
    : '<li>Nenhuma matéria visível.</li>';

  ocultas.innerHTML = materiasOcultas.length
    ? materiasOcultas.map(m => `<li><span class="nome">${escapar(m.nome)}</span><button class="btn" data-restaurar-materia="${m.id}">Restaurar</button></li>`).join('')
    : '<li>Nenhuma matéria ocultada.</li>';
}


// ---------- filtros e busca ----------
$('filtros').addEventListener('click', (e) => {
  const botao = e.target.closest('.chip');
  if (!botao) return;
  materiaSelecionada = botao.dataset.materia;
  desenharFiltros();
  carregarVideos();
});

let esperaDaBusca;
$('busca').addEventListener('input', (e) => {
  clearTimeout(esperaDaBusca);
  esperaDaBusca = setTimeout(() => {
    textoBusca = e.target.value.trim();
    carregarVideos();
  }, 350);
});

// ---------- ações nos cards ----------
$('lista-videos').addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-acao]');
  if (!botao) return;

  const card = botao.closest('.card');
  const video = videos.find((v) =>
    String(v.id) === String(card.dataset.id) &&
    (v.origem || 'global') === card.dataset.origem
  );
  if (!video) return;
  const acao = botao.dataset.acao;

  if (acao === 'assistir') {
    $('player-titulo').textContent = video.titulo;
    $('player').src = `https://www.youtube-nocookie.com/embed/${video.youtube_id}?autoplay=1`;
    $('modal-player').showModal();
  }

  if (acao === 'assistido') {
    try {
      const rota = video.origem === 'pessoal'
        ? `/meus-videos/${video.id}/assistido`
        : `/videos/${video.id}/assistido`;
      await api(rota, { method: 'PATCH' });
      await carregarVideos();
    } catch (erro) {
      avisar(erro.message, true);
    }
  }

  if (acao === 'ocultar' && video.origem !== 'pessoal') {
    if (!confirm(`Ocultar "${video.titulo}" somente da sua lista?`)) return;
    try {
      await api(`/videos/ocultos/${video.id}`, { method: 'POST' });
      avisar('Vídeo removido da sua lista');
      await carregarVideos();
    } catch (erro) { avisar(erro.message, true); }
  }

  if (acao === 'editar') abrirFormulario(video);

  if (acao === 'excluir') {
    if (video.origem !== 'pessoal' && !perfil.admin) return;
    const mensagem = video.origem === 'pessoal'
      ? `Excluir "${video.titulo}" da sua lista pessoal?`
      : `Excluir "${video.titulo}" do catálogo compartilhado?`;
    if (!confirm(mensagem)) return;
    try {
      const rota = video.origem === 'pessoal'
        ? `/meus-videos/${video.id}`
        : `/videos/${video.id}`;
      await api(rota, { method: 'DELETE' });
      avisar(video.origem === 'pessoal' ? 'Vídeo pessoal excluído' : 'Vídeo excluído do catálogo');
      await carregarVideos();
    } catch (erro) {
      avisar(erro.message, true);
    }
  }
});

// ---------- formulário de vídeo ----------
$('btn-videos-ocultos').addEventListener('click', async () => {
  const area = $('area-videos-ocultos'); area.hidden = !area.hidden;
  if (!area.hidden) await carregarVideosOcultos();
});

$('lista-videos-ocultos').addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-restaurar-video]'); if (!botao) return;
  try {
    await api(`/videos/ocultos/${botao.dataset.restaurarVideo}`, { method: 'DELETE' });
    avisar('Vídeo restaurado à sua lista'); await carregarVideosOcultos(); await carregarVideos();
  } catch (erro) { avisar(erro.message, true); }
});

function abrirFormulario(video = null, pessoal = false) {
  videoEmEdicao = video;
  modoVideoPessoal = pessoal;
  desenharSelectDeMaterias();
  $('form-video').reset();
  $('form-video-erro').hidden = true;
  $('campo-url').required = true;
  $('campo-url').disabled = false;

  if (video) {
    $('form-video-titulo').textContent = 'Editar vídeo';
    $('campo-url').value = `https://www.youtube.com/watch?v=${video.youtube_id}`;
    $('campo-url').disabled = true; // o link não muda na edição
    $('campo-titulo').value = video.titulo;
    $('campo-materia').value = video.materia_id;
    $('campo-assunto').value = video.assunto || '';
    $('campo-canal').value = video.canal || '';
  } else {
    $('form-video-titulo').textContent = modoVideoPessoal ? 'Adicionar vídeo à minha lista' : 'Novo vídeo do catálogo';
    $('campo-url').disabled = false;
  }

  $('modal-video').showModal();
}

$('btn-novo-video').addEventListener('click', () => abrirFormulario());
$('btn-meu-video').addEventListener('click', () => abrirFormulario(null, true));

$('form-video').addEventListener('submit', async (e) => {
  e.preventDefault();

  const corpo = {
    titulo: $('campo-titulo').value,
    materia_id: Number($('campo-materia').value),
    assunto: $('campo-assunto').value,
    canal: $('campo-canal').value
  };

  try {
    if (videoEmEdicao) {
      if (modoVideoPessoal) throw new Error('Vídeos pessoais não podem ser editados por este formulário.');
      await api(`/videos/${videoEmEdicao.id}`, { method: 'PUT', body: JSON.stringify(corpo) });
      avisar('Vídeo atualizado');
    } else {
      corpo.url = $('campo-url').value;
      const rota = modoVideoPessoal ? '/meus-videos' : '/videos';
      await api(rota, { method: 'POST', body: JSON.stringify(corpo) });
      avisar(modoVideoPessoal ? 'Vídeo adicionado à sua lista pessoal' : 'Vídeo cadastrado no catálogo');
    }
    $('modal-video').close();
    await carregarVideos();
  } catch (erro) {
    $('form-video-erro').textContent = erro.message;
    $('form-video-erro').hidden = false;
  }
});

// ---------- matérias ----------
$('btn-materias').addEventListener('click', () => {
  $('form-materia-erro').hidden = true;
  $('modal-materias').showModal();
});

$('form-materia').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/materias', {
      method: 'POST',
      body: JSON.stringify({ nome: $('materia-nome').value, cor: $('materia-cor').value })
    });
    $('form-materia').reset();
    $('form-materia-erro').hidden = true;
    carregarMaterias();
  } catch (erro) {
    $('form-materia-erro').textContent = erro.message;
    $('form-materia-erro').hidden = false;
  }
});

$('lista-materias').addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-excluir-materia]');
  if (!botao) return;

  try {
    await api(`/materias/${botao.dataset.excluirMateria}`, { method: 'DELETE' });
    $('form-materia-erro').hidden = true;
    carregarMaterias();
  } catch (erro) {
    // aqui aparece o 409 quando a matéria ainda tem vídeos
    $('form-materia-erro').textContent = erro.message;
    $('form-materia-erro').hidden = false;
  }
});

$('btn-materias-pessoais').addEventListener('click', async () => {
  const area = $('area-materias-pessoais');
  area.hidden = !area.hidden;
  if (!area.hidden) await carregarMaterias();
});

$('lista-materias-pessoais').addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-ocultar-materia]');
  if (!botao) return;
  const materia = materias.find(m => String(m.id) === botao.dataset.ocultarMateria);
  if (!materia || !confirm(`Ocultar "${materia.nome}" e seus vídeos da sua lista?`)) return;
  try {
    await api(`/materias/ocultas/${materia.id}`, { method: 'POST' });
    if (String(materiaSelecionada) === String(materia.id)) materiaSelecionada = '';
    await carregarMaterias();
    await carregarVideos();
    avisar('Matéria ocultada somente da sua lista');
  } catch (erro) { avisar(erro.message, true); }
});

$('lista-materias-ocultas').addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-restaurar-materia]');
  if (!botao) return;
  try {
    await api(`/materias/ocultas/${botao.dataset.restaurarMateria}`, { method: 'DELETE' });
    await carregarMaterias();
    await carregarVideos();
    avisar('Matéria restaurada à sua lista');
  } catch (erro) { avisar(erro.message, true); }
});
// ---------- fechar modais ----------
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-fechar]')) e.target.closest('dialog').close();
});

// para o vídeo quando fecha o player
$('modal-player').addEventListener('close', () => {
  $('player').src = '';
});

// ---------- começo ----------
(async () => {
  try {
    await iniciarConta();
  } catch (erro) {
    avisar('Não consegui falar com o servidor: ' + erro.message, true);
  }
})();
