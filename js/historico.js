'use strict';

const LS_HIST_EXEC = 'gpsdvr_historico_execucoes_v1';
const MAX_HISTORICO = 15;

function getHistoricoExecucoes() {
  try {
    return JSON.parse(localStorage.getItem(LS_HIST_EXEC) || '[]');
  } catch { return []; }
}

function salvarHistoricoExecucoes(lista) {
  localStorage.setItem(LS_HIST_EXEC, JSON.stringify(lista.slice(0, MAX_HISTORICO)));
}

/**
 * Chamado em app.js depois de processar GPS/DVR.
 * resultados: array completo (aprovados + removidos)
 */
function registrarExecucao(tipo, resultados) {
  const aprovados = resultados.filter(r => r.aprovado);
  const resumo = resumoRelatorio(resultados);

  const entrada = {
    id: Date.now(),
    dataHora: new Date().toISOString(),
    tipo: tipo, // 'gps' | 'dvr'
    totalEntrada: resultados.length,
    totalAprovados: aprovados.length,
    porEtapa: {},
    aprovados: aprovados.map(r => ({
      veiculo: r.veiculo,
      filial: r.filial,
      tipo: tipo,
      tempo: r.tempoFormatado,
      horas: r.horas || 0
    }))
  };

  for (const et of (resumo.sequencia || [])) {
    entrada.porEtapa[et.nome] = et.removeu;
  }

  const lista = getHistoricoExecucoes();
  lista.unshift(entrada); // mais recente primeiro
  salvarHistoricoExecucoes(lista);
}

function limparHistoricoExecucoes() {
  if (!confirm('Tem certeza que deseja apagar o histórico de execuções?')) return;
  localStorage.removeItem(LS_HIST_EXEC);
  renderHistoricoExecucoes();
  if (typeof renderDashboard === 'function') renderDashboard();
}

function renderHistoricoExecucoes() {
  const container = document.getElementById('historico-lista');
  if (!container) return;

  const lista = getHistoricoExecucoes();
  container.innerHTML = '';

  if (!lista.length) {
    container.innerHTML = '<div class="vazio">Nenhuma execução registrada ainda.</div>';
    return;
  }

  lista.forEach((exec) => {
    const card = document.createElement('div');
    card.className = 'historico-card';

    const dt = new Date(exec.dataHora);
    const dataFmt = dt.toLocaleDateString('pt-BR') + ' ' + dt.toLocaleTimeString('pt-BR').slice(0, 5);

    const head = document.createElement('div');
    head.className = 'historico-head';

    const titulo = document.createElement('div');
    titulo.innerHTML = `
      <span class="checklist-tag tag-${exec.tipo}">${exec.tipo}</span>
      <strong style="margin-left:8px">${dataFmt}</strong>
      <span style="margin-left:12px; color:var(--text-muted); font-size:13px;">
        Entrada: ${exec.totalEntrada} · Aprovados: <strong>${exec.totalAprovados}</strong>
      </span>
    `;
    head.appendChild(titulo);

    const btnEnviar = document.createElement('button');
    btnEnviar.className = 'btn btn-pequeno';
    btnEnviar.textContent = 'Reenviar ao Checklist';
    btnEnviar.disabled = exec.totalAprovados === 0;
    btnEnviar.onclick = () => reenviarAoChecklist(exec.id);
    head.appendChild(btnEnviar);

    card.appendChild(head);

    // Detalhe por etapa
    const etapas = Object.entries(exec.porEtapa || {}).filter(([, v]) => v > 0);
    if (etapas.length) {
      const detalhe = document.createElement('div');
      detalhe.className = 'historico-detalhe';
      detalhe.innerHTML = etapas.map(([nome, qtd]) =>
        `<span class="historico-etapa">${nome}: −${qtd}</span>`
      ).join('');
      card.appendChild(detalhe);
    }

    container.appendChild(card);
  });
}

function reenviarAoChecklist(idExec) {
  const lista = getHistoricoExecucoes();
  const exec = lista.find(e => e.id === idExec);
  if (!exec) return;

  const qtd = exec.aprovados.length;
  if (!qtd) { alert('Essa execução não tem veículos aprovados.'); return; }

  if (!confirm(`Adicionar ${qtd} veículo(s) aprovado(s) ao Checklist? Duplicados serão ignorados.`)) return;

  // Reutiliza adicionarAoChecklist (já ignora duplicados por veículo)
  adicionarAoChecklist(exec.aprovados, exec.tipo);
  renderChecklist();
  alert(`${qtd} veículo(s) reenviado(s) ao Checklist.`);
}
