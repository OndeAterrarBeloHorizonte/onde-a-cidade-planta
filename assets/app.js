/* Onde a cidade planta — acervo de iniciativas agroalimentares de Belo Horizonte.
   Site estático: toda a informação vem de data/iniciativas.json. */

const SERIES = ['--serie-1', '--serie-2', '--serie-3'];
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const semAcento = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

let ACERVO = null, TIPOS = {}, EIXOS = {}, REGIONAIS = [], INICIATIVAS = [], LIMITE = null;
let CONCEITOS = [], MATERIAIS = [], TIPOS_MATERIAL = {};
let ORGANIZACOES = [], TIPOS_ORG = {};
const filtroBib = { tipos: new Set(), temas: new Set(), ambitos: new Set(), busca: '' };
const filtroRede = { tipos: new Set() };
let mapa = null, camadaPontos = null, camadaRegionais = null;

const filtro = { busca: '', tipos: new Set(), eixos: new Set(), regionais: new Set() };

Promise.all([
  fetch('data/iniciativas.json').then(r => r.json()),
  fetch('data/bh-limite.geojson').then(r => r.json()),
  fetch('data/materiais.json').then(r => (r.ok ? r.json() : { tipos: [], materiais: [] })),
  fetch('data/organizacoes.json').then(r => (r.ok ? r.json() : { tipos: [], organizacoes: [] }))
]).then(([base, limite, biblioteca, rede]) => {
  MATERIAIS = biblioteca.materiais || [];
  (biblioteca.tipos || []).forEach(t => { TIPOS_MATERIAL[t.id] = t; });
  ORGANIZACOES = rede.organizacoes || [];
  (rede.tipos || []).forEach(t => { TIPOS_ORG[t.id] = t; });
  ACERVO = base.acervo;
  INICIATIVAS = base.iniciativas;
  REGIONAIS = base.regionais || [];
  CONCEITOS = base.conceitos || [];
  LIMITE = limite;
  base.tipos.forEach(t => { TIPOS[t.id] = { ...t, hex: css(SERIES[(t.cor - 1) % SERIES.length]) }; });
  (base.eixos || []).forEach(e => { EIXOS[e.id] = e; });

  montarAbertura();
  montarAcervo();
  montarConceitos();
  montarBiblioteca();
  montarRede();
  montarMapa();
  montarControles();
  aplicar();

  window.addEventListener('hashchange', rotear);
  rotear();
});

/* ---------- abertura ---------- */

function montarAbertura() {
  document.getElementById('titulo-principal').textContent = ACERVO.titulo;
  document.getElementById('subtitulo-principal').textContent = ACERVO.subtitulo;
  document.getElementById('n-iniciativas').textContent = INICIATIVAS.length;
  document.getElementById('n-regionais').textContent =
    new Set(INICIATIVAS.map(i => i.regional).filter(Boolean)).size;
  document.getElementById('n-tipos').textContent = new Set(INICIATIVAS.map(i => i.tipo)).size;
}

/* ---------- acervo (sempre completo: a entrada é pela iniciativa) ---------- */

function montarAcervo() {
  document.getElementById('lista-acervo').innerHTML = INICIATIVAS.map(i => {
    const tipo = TIPOS[i.tipo];
    const capa = (i.imagens || [])[0];
    return '<a class="entrada" href="#/iniciativa/' + i.slug + '">' +
      '<div class="capa">' +
        (capa
          ? '<img src="assets/fotos/mini/' + capa.arquivo + '" alt="' + capa.legenda + '" loading="lazy">'
          : '<span class="capa-vazia" aria-hidden="true"></span>') +
      '</div>' +
      '<div class="entrada-texto">' +
        '<p class="lugar"><span class="marcador" style="--cor:' + tipo.hex + '">' + tipo.rotulo +
          '</span><span class="regional-tag">Regional ' + i.regional + '</span></p>' +
        '<h3 class="nome">' + i.nome + '</h3>' +
        '<p class="resumo' + (i.resumo ? '' : ' vazio') + '">' +
          (i.resumo || 'Ficha em aberto — faltam descrição e funcionamento.') + '</p>' +
        '<p class="endereco-entrada">' + i.endereco + '</p>' +
      '</div>' +
    '</a>';
  }).join('');
}

/* ---------- dicionário de conceitos ---------- */

function montarConceitos() {
  const alvo = document.getElementById('lista-conceitos');
  if (!alvo) return;
  const ordenados = [...CONCEITOS].sort((a, b) => a.termo.localeCompare(b.termo, 'pt-BR'));
  alvo.innerHTML = ordenados.map(c =>
    '<article class="verbete">' +
      '<h3>' + c.termo + '</h3>' +
      c.definicao.split('\n').map(par => '<p>' + par + '</p>').join('') +
    '</article>'
  ).join('');
}

/* ---------- biblioteca ---------- */

function montarBiblioteca() {
  const alvoTipos = document.getElementById('filtros-material');
  if (!alvoTipos) return;

  const presentes = new Set(MATERIAIS.map(m => m.tipo));
  Object.values(TIPOS_MATERIAL).filter(t => presentes.has(t.id)).forEach(t => {
    const b = ficha(alvoTipos, t.id, t.rotulo);
    b.addEventListener('click', () => alternar(filtroBib.tipos, t.id, b, pintarBiblioteca));
  });

  const alvoAmbitos = document.getElementById('filtros-ambito');
  const ordemAmbito = ['Belo Horizonte', 'Minas Gerais', 'Brasil', 'Internacional'];
  const ambitos = [...new Set(MATERIAIS.map(m => m.ambito).filter(Boolean))]
    .sort((a, b) => {
      const ia = ordemAmbito.indexOf(a), ib = ordemAmbito.indexOf(b);
      return (ia < 0 ? 9 : ia) - (ib < 0 ? 9 : ib) || a.localeCompare(b, 'pt-BR');
    });
  ambitos.forEach(nome => {
    const b = ficha(alvoAmbitos, nome, nome);
    b.addEventListener('click', () => alternar(filtroBib.ambitos, nome, b, pintarBiblioteca));
  });

  const alvoTemas = document.getElementById('filtros-tema');
  const temas = new Set(MATERIAIS.flatMap(m => m.temas || []));
  Object.values(EIXOS).filter(e => temas.has(e.id)).forEach(e => {
    const b = ficha(alvoTemas, e.id, e.rotulo);
    b.addEventListener('click', () => alternar(filtroBib.temas, e.id, b, pintarBiblioteca));
  });

  const busca = document.getElementById('busca-material');
  busca.addEventListener('input', () => {
    filtroBib.busca = busca.value.trim().toLowerCase();
    pintarBiblioteca();
  });

  document.getElementById('limpar-biblioteca').addEventListener('click', () => {
    filtroBib.tipos.clear(); filtroBib.temas.clear(); filtroBib.ambitos.clear();
    filtroBib.busca = ''; busca.value = '';
    document.querySelectorAll('.barra-biblioteca .ficha-filtro')
      .forEach(b => b.setAttribute('aria-pressed', 'false'));
    pintarBiblioteca();
  });

  pintarBiblioteca();
}

function alternar(conjunto, valor, botao, redesenhar) {
  conjunto.has(valor) ? conjunto.delete(valor) : conjunto.add(valor);
  botao.setAttribute('aria-pressed', conjunto.has(valor));
  redesenhar();
}

function pintarBiblioteca() {
  const termo = semAcento(filtroBib.busca);
  const visiveis = MATERIAIS.filter(m => {
    if (filtroBib.tipos.size && !filtroBib.tipos.has(m.tipo)) return false;
    if (filtroBib.ambitos.size && !filtroBib.ambitos.has(m.ambito)) return false;
    if (filtroBib.temas.size && !(m.temas || []).some(t => filtroBib.temas.has(t))) return false;
    if (!termo) return true;
    const campos = [m.titulo, m.subtitulo, m.autoria, m.ambito, m.descricao,
      (m.temas || []).map(t => (EIXOS[t] || {}).rotulo).join(' '),
      (TIPOS_MATERIAL[m.tipo] || {}).rotulo].join(' ');
    return semAcento(campos).includes(termo);
  });

  const total = MATERIAIS.length;
  const conta = document.getElementById('contagem-materiais');
  conta.textContent = visiveis.length === total
    ? total + ' registros'
    : visiveis.length + ' de ' + total + ' registros';

  document.getElementById('lista-materiais').innerHTML = visiveis.map(m => {
    const credito = [m.autoria, m.fonte, m.ano].filter(Boolean).join(' · ');
    const nota = m.link_nota ? '<span class="sem-link">' + m.link_nota + '</span>' : '';
    const titulo = m.url
      ? '<a href="' + m.url + '" rel="noopener">' + m.titulo + '</a>'
      : m.titulo;
    return '<article class="material">' +
      '<p class="tipo-material">' + ((TIPOS_MATERIAL[m.tipo] || {}).rotulo || m.tipo) +
        (m.ambito ? '<span class="ambito-material">' + m.ambito + '</span>' : '') + '</p>' +
      '<h3>' + titulo + '</h3>' +
      (m.subtitulo ? '<p class="subtitulo-material">' + m.subtitulo + '</p>' : '') +
      '<p class="credito-material">' + credito + nota + '</p>' +
      '<p class="nota-material">' + m.descricao + '</p>' +
      '<p class="rodape-material">' +
        (m.temas || []).map(t => '<span class="tema">' + ((EIXOS[t] || {}).rotulo || t) + '</span>').join('') +
        (m.acessado_em ? '<span class="acesso">acesso em ' +
          m.acessado_em.split('-').reverse().join('/') + '</span>' : '') +
      '</p>' +
    '</article>';
  }).join('') || '<p class="resultado nenhum">Nenhum material atende a esses filtros.</p>';
}

/* ---------- rede ---------- */

function montarRede() {
  const alvo = document.getElementById('filtros-organizacao');
  if (!alvo) return;

  const presentes = new Set(ORGANIZACOES.map(o => o.tipo));
  Object.values(TIPOS_ORG).filter(t => presentes.has(t.id)).forEach(t => {
    const b = ficha(alvo, t.id, t.rotulo);
    b.addEventListener('click', () => alternar(filtroRede.tipos, t.id, b, pintarRede));
  });

  document.getElementById('limpar-rede').addEventListener('click', () => {
    filtroRede.tipos.clear();
    document.querySelectorAll('.barra-rede .ficha-filtro')
      .forEach(b => b.setAttribute('aria-pressed', 'false'));
    pintarRede();
  });

  pintarRede();
}

function pintarRede() {
  const visiveis = ORGANIZACOES.filter(o =>
    !filtroRede.tipos.size || filtroRede.tipos.has(o.tipo));

  document.getElementById('lista-organizacoes').innerHTML = visiveis.map(o => {
    const elos = [];
    if (o.site) elos.push('<a href="' + o.site + '" rel="noopener">site</a>');
    if (o.instagram) elos.push('<a href="https://instagram.com/' + o.instagram.replace('@', '') +
      '" rel="noopener">@' + o.instagram.replace('@', '') + '</a>');
    const sub = [o.nome_completo, o.vinculo].filter(Boolean).join(' — ');
    return '<article class="organizacao">' +
      '<p class="tipo-material">' + ((TIPOS_ORG[o.tipo] || {}).rotulo || o.tipo) +
        (o.desde ? ' · desde ' + o.desde : '') + '</p>' +
      '<h3>' + o.nome + '</h3>' +
      (sub ? '<p class="subtitulo-material">' + sub + '</p>' : '') +
      '<p class="nota-material">' + o.descricao + '</p>' +
      '<p class="rodape-material">' +
        (o.temas || []).map(t => '<span class="tema">' + ((EIXOS[t] || {}).rotulo || t) + '</span>').join('') +
        (elos.length ? '<span class="elos">' + elos.join('<span class="sep">·</span>') + '</span>' : '') +
      '</p>' +
    '</article>';
  }).join('') || '<p class="resultado nenhum">Nenhuma organização atende a esses filtros.</p>';
}

/* ---------- mapa ---------- */

function montarMapa() {
  const noToque = L.Browser.mobile;
  mapa = L.map('mapa', {
    scrollWheelZoom: false,
    dragging: !noToque,
    tap: false
  });
  if (noToque) ativacaoSobToque();
  L.control.scale({ imperial: false }).addTo(mapa);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; colaboradores do <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19
  }).addTo(mapa);

  const contorno = L.geoJSON(LIMITE, {
    style: { color: css('--traco'), weight: 1.6, fillColor: css('--tinta'), fillOpacity: 0.035 },
    interactive: false
  }).addTo(mapa);
  mapa.fitBounds(contorno.getBounds(), { padding: [20, 20] });
  camadaPontos = L.layerGroup().addTo(mapa);
  setTimeout(() => {
    mapa.invalidateSize();
    mapa.fitBounds(contorno.getBounds(), { padding: [20, 20] });
  }, 120);

  // Camada opcional: aparece só se data/regionais.geojson existir no repositório.
  fetch('data/regionais.geojson')
    .then(r => (r.ok ? r.json() : Promise.reject()))
    .then(geo => {
      camadaRegionais = L.geoJSON(geo, {
        style: { color: css('--traco'), weight: 0.8, opacity: 0.5, fill: false, dashArray: '3 3' },
        interactive: false
      });
      const caixa = document.getElementById('alternar-regionais');
      caixa.closest('.opcao-camada').classList.remove('oculto');
      caixa.addEventListener('change', e => {
        e.target.checked ? camadaRegionais.addTo(mapa) : mapa.removeLayer(camadaRegionais);
      });
    })
    .catch(() => {});
}

/* No celular, o mapa começa travado: um toque o libera, e a página
   continua rolando normalmente até lá. */
function ativacaoSobToque() {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'ativar-mapa';
  botao.innerHTML = '<span>Toque para explorar o mapa</span>';
  botao.addEventListener('click', () => {
    mapa.dragging.enable();
    botao.remove();
  });
  document.querySelector('.moldura-mapa').appendChild(botao);
}

/* ---------- filtros ---------- */

function passa(i) {
  const q = semAcento(filtro.busca);
  if (q && !semAcento(i.nome + ' ' + (i.nome_completo || '') + ' ' + i.endereco).includes(q)) return false;
  if (filtro.tipos.size && !filtro.tipos.has(i.tipo)) return false;
  if (filtro.regionais.size && !filtro.regionais.has(i.regional)) return false;
  if (filtro.eixos.size && !(i.eixos || []).some(e => filtro.eixos.has(e))) return false;
  return true;
}

function ficha(alvo, id, rotulo, cor) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ficha-filtro';
  b.dataset.id = id;
  if (cor) b.style.setProperty('--cor', cor);
  b.innerHTML = (cor ? '<span class="pastilha"></span>' : '') + rotulo;
  b.setAttribute('aria-pressed', 'false');
  alvo.appendChild(b);
  return b;
}

function montarControles() {
  const ligar = (conjunto, botao) => {
    botao.addEventListener('click', () => {
      const id = botao.dataset.id;
      conjunto.has(id) ? conjunto.delete(id) : conjunto.add(id);
      botao.setAttribute('aria-pressed', conjunto.has(id));
      aplicar();
    });
  };

  const alvoTipo = document.getElementById('filtros-tipo');
  Object.values(TIPOS).forEach(t => ligar(filtro.tipos, ficha(alvoTipo, t.id, t.rotulo, t.hex)));

  const alvoEixo = document.getElementById('filtros-eixo');
  Object.values(EIXOS).forEach(e => ligar(filtro.eixos, ficha(alvoEixo, e.id, e.rotulo)));

  const alvoRegional = document.getElementById('filtros-regional');
  REGIONAIS.forEach(r => ligar(filtro.regionais, ficha(alvoRegional, r, r)));

  document.getElementById('busca').addEventListener('input', e => {
    filtro.busca = e.target.value;
    aplicar();
  });

  document.getElementById('limpar').addEventListener('click', () => {
    filtro.busca = '';
    document.getElementById('busca').value = '';
    [filtro.tipos, filtro.eixos, filtro.regionais].forEach(c => c.clear());
    document.querySelectorAll('.ficha-filtro').forEach(b => b.setAttribute('aria-pressed', 'false'));
    aplicar();
  });
}

function aplicar() {
  const visiveis = INICIATIVAS.filter(passa);
  desenharPontos(visiveis);
  montarTabela(visiveis);
  montarDistribuicao(visiveis);

  const total = INICIATIVAS.length;
  const alvo = document.getElementById('resultado');
  alvo.textContent = visiveis.length === total
    ? total + (total === 1 ? ' iniciativa no acervo' : ' iniciativas no acervo')
    : visiveis.length + ' de ' + total + ' iniciativas';
  alvo.classList.toggle('nenhum', visiveis.length === 0);
  if (visiveis.length === 0) alvo.textContent = 'Nenhuma iniciativa atende a esses filtros.';
}

function desenharPontos(lista) {
  camadaPontos.clearLayers();
  lista.forEach(i => {
    const [lon, lat] = i.coordenadas;
    L.circleMarker([lat, lon], {
      radius: 8, color: css('--papel'), weight: 2.5,
      fillColor: TIPOS[i.tipo].hex, fillOpacity: 1
    })
      .bindPopup(
        '<div class="pop-nome">' + (i.nome_curto || i.nome) + '</div>' +
        '<div>' + TIPOS[i.tipo].rotulo + ' · Regional ' + i.regional + '</div>' +
        '<div style="margin-top:8px"><a href="#/iniciativa/' + i.slug + '">Ver ficha</a></div>'
      )
      .bindTooltip(i.nome_curto || i.nome, { direction: 'top', offset: [0, -9] })
      .addTo(camadaPontos);
  });
}

function montarTabela(lista) {
  document.getElementById('corpo-tabela').innerHTML = lista.map(i =>
    '<tr><td>' + (i.nome_curto || i.nome) + '</td><td>' + TIPOS[i.tipo].rotulo + '</td><td>' + i.regional + '</td></tr>'
  ).join('') || '<tr><td colspan="3">—</td></tr>';
}

function montarDistribuicao(lista) {
  const contagem = {};
  REGIONAIS.forEach(r => { contagem[r] = 0; });
  lista.forEach(i => { if (i.regional in contagem) contagem[i.regional]++; });
  const maior = Math.max(1, ...Object.values(contagem));

  document.getElementById('distribuicao').innerHTML = REGIONAIS.map(r => {
    const n = contagem[r];
    return '<li' + (n ? '' : ' class="zerada"') + '>' +
      '<span class="reg">' + r + '</span>' +
      '<span class="barra"><span style="width:' + (n / maior * 100) + '%"></span></span>' +
      '<span class="num">' + n + '</span></li>';
  }).join('');

  const vazias = REGIONAIS.filter(r => !contagem[r]);
  document.getElementById('nota-vazios').textContent = vazias.length
    ? (vazias.length === 1
        ? 'Uma regional ainda sem registro: ' + vazias[0] + '.'
        : vazias.length + ' regionais ainda sem registro: ' + vazias.join(', ') + '.')
    : 'Todas as regionais têm ao menos um registro.';
}

/* ---------- ficha ---------- */

const ABAS = ['bh', 'hortas', 'sobre', 'biblioteca', 'rede', 'conceitos', 'equipe', 'contato', 'dados'];
const ABA_PADRAO = 'bh';

function mostrarAba(aba) {
  ABAS.forEach(nome => {
    document.getElementById('painel-' + nome).classList.toggle('oculto', nome !== aba);
  });
  document.getElementById('ficha').classList.add('oculto');
  document.querySelectorAll('nav .vinculos a').forEach(a => {
    a.classList.toggle('ativa', a.dataset.aba === aba);
    if (a.dataset.aba === aba) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (aba === 'bh' && mapa) setTimeout(() => mapa.invalidateSize(), 60);
}

function rotear() {
  const rota = location.hash.replace(/^#\/?/, '');
  const ficha = rota.match(/^iniciativa\/(.+)$/);
  const alvo = ficha && INICIATIVAS.find(i => i.slug === decodeURIComponent(ficha[1]));

  if (alvo) {
    ABAS.forEach(nome => document.getElementById('painel-' + nome).classList.add('oculto'));
    document.getElementById('ficha').classList.remove('oculto');
    document.querySelectorAll('nav .vinculos a').forEach(a => {
      a.classList.toggle('ativa', a.dataset.aba === 'hortas');
    });
    montarFicha(alvo);
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }

  mostrarAba(ABAS.includes(rota) ? rota : ABA_PADRAO);
  if (!ABAS.includes(rota) && rota !== '') history.replaceState(null, '', '#/' + ABA_PADRAO);
  window.scrollTo({ top: 0, behavior: 'auto' });
}

const linhaDado = (rotulo, valor) => (valor ? '<dt>' + rotulo + '</dt><dd>' + valor + '</dd>' : '');

function montarFicha(i) {
  const tipo = TIPOS[i.tipo];
  const [lon, lat] = i.coordenadas;
  const contatos = Object.entries(i.contato || {})
    .map(([k, v]) => '<a href="' + (k === 'email' ? 'mailto:' + v : v) + '">' + v + '</a>').join('<br>');
  const eixos = (i.eixos || []).map(e => (EIXOS[e] || {}).rotulo || e).join(', ');
  const galeria = (i.imagens || []).slice(1);
  const capa = (i.imagens || [])[0];

  document.getElementById('ficha').innerHTML =
    '<div class="envelope">' +
      '<a class="voltar" href="#/hortas">Voltar às hortas urbanas</a>' +
      '<h1>' + i.nome + '</h1>' +
      (i.nome_completo ? '<p class="extenso">' + i.nome_completo + '</p>' : '') +
      '<p class="marcador" style="--cor:' + tipo.hex + '">' + tipo.rotulo + '</p>' +
      '<div class="corpo">' +
        '<div>' +
          (i.descricao
            ? '<p>' + i.descricao.split('\n').join('</p><p>') + '</p>'
            : '<p class="pendente">A descrição desta iniciativa ainda não foi escrita. ' +
              'O que se sabe até aqui está nos dados ao lado.</p>') +
          (galeria.length
            ? '<div class="galeria">' + galeria.map((g, n) =>
                '<figure><img src="assets/fotos/' + g.arquivo + '" alt="' + g.legenda +
                '" loading="lazy" data-foto="' + (n + 1) + '"><figcaption>' + g.legenda +
                '</figcaption></figure>').join('') +
              '</div>'
            : '') +
          (i.parcerias && i.parcerias.length
            ? '<h3 class="sub-ficha">Parcerias</h3><p>' + i.parcerias.join(', ') + '</p>' : '') +
          (i.fontes && i.fontes.length
            ? '<h3 class="sub-ficha">Fontes</h3><ul>' +
              i.fontes.map(f => '<li>' + (f.url ? '<a href="' + f.url + '">' + f.titulo + '</a>' : f.titulo) + '</li>').join('') + '</ul>'
            : '') +
        '</div>' +
        '<div>' +
          (capa ? '<figure class="abre-ficha">' +
              '<img src="assets/fotos/' + capa.arquivo + '" alt="' + capa.legenda +
              '" data-foto="0">' +
              '<figcaption>' + capa.legenda + '</figcaption></figure>' +
              ((i.imagens || []).length > 1
                ? '<button class="ver-todas" type="button" data-foto="0">' +
                  'Arquivo de fotos<span class="quantas">' + i.imagens.length + '</span></button>'
                : '')
            : '') +
          '<div class="mini" id="mini-mapa"></div>' +
          '<dl>' +
            linhaDado('Endereço', i.endereco) +
            linhaDado('CEP', i.cep) +
            linhaDado('Regional', i.regional) +
            linhaDado('Eixos', eixos) +
            linhaDado('Funcionamento', i.funcionamento) +
            linhaDado('Contato', contatos) +
            linhaDado('Coordenadas', lat.toFixed(5) + ', ' + lon.toFixed(5)) +
            linhaDado('Precisão', i.precisao === 'rua' ? 'nível da rua, não do número' : i.precisao) +
            linhaDado('Fotografias', (i.imagens || []).length ? i.imagens[0].credito : '') +
          '</dl>' +
        '</div>' +
      '</div>' +
    '</div>';

  document.querySelectorAll('#ficha [data-foto]').forEach(el => {
    el.addEventListener('click', () => abrirVisor(i.imagens, Number(el.dataset.foto)));
  });

  const mini = L.map('mini-mapa', {
    zoomControl: false, scrollWheelZoom: false, dragging: false,
    doubleClickZoom: false, attributionControl: false
  }).setView([lat, lon], 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(mini);
  L.circleMarker([lat, lon], {
    radius: 9, color: css('--papel'), weight: 3, fillColor: tipo.hex, fillOpacity: 1
  }).addTo(mini);
}

/* ---------- rodapé ---------- */

function montarRodape() {
  const data = new Date(ACERVO.atualizado_em);
  document.getElementById('rodape-responsavel').textContent =
    'Núcleo de Estudos em Composições Organizacionais e Socioambientais, FACE/UFMG.';
  document.getElementById('rodape-atualizacao').textContent = 'Última atualização: ' +
    data.toLocaleDateString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: 'long', year: 'numeric' }) + '.';
  document.getElementById('rodape-licenca').textContent =
    'Os dados do acervo estão sob licença ' + ACERVO.licenca + ' — o reúso é livre, com atribuição.';
  document.getElementById('rodape-citacao').innerHTML =
    ACERVO.responsavel + '. <em>' + ACERVO.titulo + '</em>: ' + ACERVO.subtitulo.toLowerCase() +
    '. ' + data.getUTCFullYear() + '. Disponível em: <code>' +
    location.origin + location.pathname + '</code>.';
}

document.addEventListener('DOMContentLoaded', () => {
  const esperar = setInterval(() => {
    if (ACERVO) { montarRodape(); clearInterval(esperar); }
  }, 60);
});


/* ---------- visualizador de fotografias ---------- */

const visor = {
  caixa: null, imagens: [], indice: 0, origem: null
};

function abrirVisor(imagens, indice) {
  if (!imagens || !imagens.length) return;
  visor.imagens = imagens;
  visor.indice = indice || 0;
  visor.origem = document.activeElement;
  visor.caixa.classList.remove('oculto');
  document.body.style.overflow = 'hidden';
  pintarVisor();
  document.getElementById('visor-fechar').focus();
}

function fecharVisor() {
  visor.caixa.classList.add('oculto');
  document.body.style.overflow = '';
  if (visor.origem && visor.origem.focus) visor.origem.focus();
}

function passarVisor(passo) {
  const total = visor.imagens.length;
  visor.indice = (visor.indice + passo + total) % total;
  pintarVisor();
}

function pintarVisor() {
  const foto = visor.imagens[visor.indice];
  const img = document.getElementById('visor-img');
  img.src = 'assets/fotos/' + foto.arquivo;
  img.alt = foto.legenda || '';
  document.getElementById('visor-legenda').textContent = foto.legenda || '';
  document.getElementById('visor-contagem').textContent =
    (visor.indice + 1) + ' de ' + visor.imagens.length +
    (foto.credito ? ' · ' + foto.credito : '');
}

function prepararVisor() {
  visor.caixa = document.getElementById('visor');
  document.getElementById('visor-fechar').addEventListener('click', fecharVisor);
  document.getElementById('visor-anterior').addEventListener('click', () => passarVisor(-1));
  document.getElementById('visor-proxima').addEventListener('click', () => passarVisor(1));
  visor.caixa.addEventListener('click', e => { if (e.target === visor.caixa) fecharVisor(); });

  document.addEventListener('keydown', e => {
    if (visor.caixa.classList.contains('oculto')) return;
    if (e.key === 'Escape') fecharVisor();
    if (e.key === 'ArrowLeft') passarVisor(-1);
    if (e.key === 'ArrowRight') passarVisor(1);
  });

  // deslizar o dedo no celular
  let x0 = null;
  visor.caixa.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  visor.caixa.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 48) passarVisor(dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive: true });
}

prepararVisor();
