/* Onde a cidade planta — acervo de iniciativas agroalimentares de Belo Horizonte.
   Site estático: toda a informação vem de data/iniciativas.json. */

const SERIES = ['--serie-1', '--serie-2', '--serie-3'];
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const semAcento = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

let ACERVO = null, TIPOS = {}, EIXOS = {}, REGIONAIS = [], INICIATIVAS = [], LIMITE = null;
let mapa = null, camadaPontos = null, camadaRegionais = null;

const filtro = { busca: '', tipos: new Set(), eixos: new Set(), regionais: new Set() };

Promise.all([
  fetch('data/iniciativas.json').then(r => r.json()),
  fetch('data/bh-limite.geojson').then(r => r.json())
]).then(([base, limite]) => {
  ACERVO = base.acervo;
  INICIATIVAS = base.iniciativas;
  REGIONAIS = base.regionais || [];
  LIMITE = limite;
  base.tipos.forEach(t => { TIPOS[t.id] = { ...t, hex: css(SERIES[(t.cor - 1) % SERIES.length]) }; });
  (base.eixos || []).forEach(e => { EIXOS[e.id] = e; });

  montarAbertura();
  montarAcervo();
  montarMapa();
  montarControles();
  aplicar();

  window.addEventListener('hashchange', rotear);
  rotear();
});

/* ---------- projeção simples para os contornos em SVG ---------- */

function anelExterno(geometria) {
  return geometria.type === 'Polygon'
    ? geometria.coordinates[0]
    : geometria.coordinates.reduce((a, b) => (b[0].length > a.length ? b[0] : a), []);
}

function projetor(anel, lado, margem) {
  const lats = anel.map(p => p[1]), lons = anel.map(p => p[0]);
  const k = Math.cos(((Math.min(...lats) + Math.max(...lats)) / 2) * Math.PI / 180);
  const x0 = Math.min(...lons) * k, x1 = Math.max(...lons) * k;
  const y0 = Math.min(...lats), y1 = Math.max(...lats);
  const escala = Math.min((lado - 2 * margem) / (x1 - x0), (lado - 2 * margem) / (y1 - y0));
  const dx = (lado - (x1 - x0) * escala) / 2, dy = (lado - (y1 - y0) * escala) / 2;
  return ([lon, lat]) => [(lon * k - x0) * escala + dx, lado - ((lat - y0) * escala + dy)];
}

const caminho = (anel, proj) =>
  anel.map((p, i) => (i ? 'L' : 'M') + proj(p).map(n => n.toFixed(1)).join(' ')).join(' ') + ' Z';

/* ---------- abertura ---------- */

function montarAbertura() {
  document.getElementById('titulo-principal').textContent = ACERVO.titulo;
  document.getElementById('subtitulo-principal').textContent = ACERVO.subtitulo;
  document.getElementById('n-iniciativas').textContent = INICIATIVAS.length;
  document.getElementById('n-regionais').textContent =
    new Set(INICIATIVAS.map(i => i.regional).filter(Boolean)).size;
  document.getElementById('n-tipos').textContent = new Set(INICIATIVAS.map(i => i.tipo)).size;

  const anel = anelExterno(LIMITE.features[0].geometry);
  const proj = projetor(anel, 400, 14);
  const d = caminho(anel, proj);
  const svg = document.getElementById('silhueta');

  const perimetro = anel.reduce((soma, p, i) => {
    if (!i) return 0;
    const a = proj(anel[i - 1]), b = proj(p);
    return soma + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }, 0);
  svg.style.setProperty('--perimetro', Math.ceil(perimetro + 20));

  svg.innerHTML =
    '<path class="preenchimento" d="' + d + '"></path>' +
    '<path class="contorno" d="' + d + '"></path>' +
    INICIATIVAS.map(i => {
      const [x, y] = proj(i.coordenadas);
      return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="7" fill="' +
             TIPOS[i.tipo].hex + '"></circle>';
    }).join('');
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

/* ---------- mapa ---------- */

function montarMapa() {
  mapa = L.map('mapa', { scrollWheelZoom: false });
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

function rotear() {
  const casa = document.getElementById('inicio');
  const painel = document.getElementById('ficha');
  const m = location.hash.match(/^#\/iniciativa\/(.+)$/);
  const alvo = m && INICIATIVAS.find(i => i.slug === decodeURIComponent(m[1]));

  if (!alvo) {
    painel.classList.add('oculto');
    casa.classList.remove('oculto');
    if (mapa) setTimeout(() => mapa.invalidateSize(), 60);
    return;
  }
  casa.classList.add('oculto');
  painel.classList.remove('oculto');
  montarFicha(alvo);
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
      '<a class="voltar" href="#acervo">Voltar ao acervo</a>' +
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
            ? '<div class="galeria">' + galeria.map(g =>
                '<figure><img src="assets/fotos/' + g.arquivo + '" alt="' + g.legenda +
                '" loading="lazy"><figcaption>' + g.legenda + '</figcaption></figure>').join('') +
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
              '<img src="assets/fotos/' + capa.arquivo + '" alt="' + capa.legenda + '">' +
              '<figcaption>' + capa.legenda + '</figcaption></figure>' : '') +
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
