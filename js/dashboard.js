'use strict';

function renderDashboard() {
  const container = document.getElementById('dashboard-conteudo');
  if (!container) return;

  const checklist = getChecklist();
  const historico = getHistoricoExecucoes();
  const ins = carregarInsumos();

  const ultima = historico[0] || null;
  const pendentes = checklist.filter(c => !c.checked).length;
  const marcados = checklist.filter(c => c.checked).length;

  // Insumos vencidos
  const vencidos = ['alocacao', 'retidos', 'motoristas', 'vendidos']
    .filter(k => ins[k] && (ins[k].vencido || !ins[k].existe)).length;

  container.innerHTML = '';

  // --- KPIs ---
  const kpis = document.createElement('div');
  kpis.className = 'dash-kpis';
  kpis.appendChild(criarKpi('Checklist', checklist.length, `${pendentes} pendente(s) · ${marcados} marcado(s)`, ''));
  kpis.appendChild(criarKpi('Última execução', ultima ? ultima.totalAprovados : '—', ultima ? `${ultima.tipo.toUpperCase()} · entrada ${ultima.totalEntrada}` : 'Nenhuma execução', ''));
  kpis.appendChild(criarKpi('Insumos vencidos', vencidos, vencidos ? 'Atualize na aba Insumos' : 'Tudo em dia', vencidos ? 'kpi-warn' : 'kpi-ok'));
  kpis.appendChild(criarKpi('Execuções salvas', historico.length, 'Histórico local', ''));
  container.appendChild(kpis);

  // --- Distribuição por filial (checklist) ---
  const cardFilial = document.createElement('div');
  cardFilial.className = 'card';
  cardFilial.appendChild(el('h2', { text: 'Checklist por filial' }));

  const porFilial = {};
  checklist.forEach(c => { porFilial[c.filial] = (porFilial[c.filial] || 0) + 1; });
  const filiais = Object.entries(porFilial).sort((a, b) => b[1] - a[1]);

  if (!filiais.length) {
    cardFilial.appendChild(el('div', { class: 'vazio', text: 'Nenhum veículo no checklist.' }));
  } else {
    cardFilial.appendChild(criarBarras(filiais));
  }
  container.appendChild(cardFilial);

  // --- Distribuição GPS vs DVR (checklist) ---
  const cardTipo = document.createElement('div');
  cardTipo.className = 'card';
  cardTipo.appendChild(el('h2', { text: 'Checklist por tipo' }));
  const gps = checklist.filter(c => c.tipo === 'gps').length;
  const dvr = checklist.filter(c => c.tipo === 'dvr').length;
  cardTipo.appendChild(criarBarras([['GPS', gps], ['DVR', dvr]]));
  container.appendChild(cardTipo);

  // --- Funil da última execução ---
  if (ultima) {
    const cardFunil = document.createElement('div');
    cardFunil.className = 'card';
    cardFunil.appendChild(el('h2', { text: `Funil — última execução (${ultima.tipo.toUpperCase()})` }));
    const etapas = Object.entries(ultima.porEtapa || {});
    if (!etapas.length) {
      cardFunil.appendChild(el('div', { class: 'vazio', text: 'Sem remoções registradas.' }));
    } else {
      cardFunil.appendChild(criarBarras(etapas.map(([k, v]) => [k, v])));
    }
    container.appendChild(cardFunil);
  }

  // --- Top tempos do checklist ---
  if (checklist.length) {
    const cardTop = document.createElement('div');
    cardTop.className = 'card';
    cardTop.appendChild(el('h2', { text: 'Maiores tempos inoperantes no checklist' }));
    const top = [...checklist].sort((a, b) => (b.horas || 0) - (a.horas || 0)).slice(0, 8);
    const lista = document.createElement('div');
    lista.className = 'dash-top-lista';
    top.forEach(c => {
      const row = document.createElement('div');
      row.className = 'dash-top-row';
      row.innerHTML = `
        <span class="checklist-tag tag-${c.tipo}">${c.tipo}</span>
        <strong>${c.veiculo}</strong>
        <span style="color:var(--text-muted)">${c.filial}</span>
        <span style="margin-left:auto; font-weight:600">${c.tempo}</span>
      `;
      lista.appendChild(row);
    });
    cardTop.appendChild(lista);
    container.appendChild(cardTop);
  }
}

function criarKpi(titulo, valor, sub, classe) {
  const d = document.createElement('div');
  d.className = 'dash-kpi ' + (classe || '');
  d.innerHTML = `
    <div class="dash-kpi-titulo">${titulo}</div>
    <div class="dash-kpi-valor">${valor}</div>
    <div class="dash-kpi-sub">${sub}</div>
  `;
  return d;
}

function criarBarras(pares) {
  const wrap = document.createElement('div');
  wrap.className = 'dash-barras';
  const max = Math.max(...pares.map(p => p[1]), 1);
  pares.forEach(([label, valor]) => {
    const row = document.createElement('div');
    row.className = 'dash-barra-row';
    const pct = Math.round((valor / max) * 100);
    row.innerHTML = `
      <span class="dash-barra-label">${label}</span>
      <div class="dash-barra-track"><div class="dash-barra-fill" style="width:${pct}%"></div></div>
      <span class="dash-barra-valor">${valor}</span>
    `;
    wrap.appendChild(row);
  });
  return wrap;
}
