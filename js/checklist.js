'use strict';

// Pega a lista salva no navegador (para não perder se mudar de aba)
function getChecklist() {
  try {
    return JSON.parse(localStorage.getItem('gpsdvr_checklist_v1') || '[]');
  } catch { return []; }
}

function salvarChecklistDB(lista) {
  localStorage.setItem('gpsdvr_checklist_v1', JSON.stringify(lista));
}

// Adiciona veículos vindos do processamento do GPS/DVR
function adicionarAoChecklist(veiculosAprovados, tipo) {
  const listaAtual = getChecklist();
  let adicionou = false;

  for (const v of veiculosAprovados) {
    // Se o veículo não estiver na lista, adiciona
    if (!listaAtual.some(item => item.veiculo === v.veiculo)) {
      listaAtual.push({
        veiculo: v.veiculo,
        filial: v.filial,
        tipo: tipo, // 'gps' ou 'dvr'
        tempo: v.tempoFormatado
      });
      adicionou = true;
    }
  }

  if (adicionou) {
    salvarChecklistDB(listaAtual);
  }
}

// Renderiza a lista visual na tela
function renderChecklist() {
  const container = document.getElementById('checklist-lista');
  if (!container) return;
  
  const lista = getChecklist();
  container.innerHTML = '';

  if (lista.length === 0) {
    container.innerHTML = '<div class="vazio">Nenhum veículo aguardando abertura de chamado.</div>';
    return;
  }

  lista.forEach((item, index) => {
    const label = document.createElement('label');
    label.className = 'checklist-item';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.onchange = (e) => {
      if (e.target.checked) {
        abrirModal(item);
        // Desmarca depois de abrir o modal para permitir clicar de novo se precisar
        setTimeout(() => e.target.checked = false, 500); 
      }
    };

    const info = document.createElement('div');
    info.className = 'checklist-item-info';

    const tag = document.createElement('span');
    tag.className = 'checklist-tag tag-' + item.tipo;
    tag.textContent = item.tipo;

    const veic = document.createElement('span');
    veic.className = 'checklist-veiculo';
    veic.textContent = `${item.veiculo} (${item.filial})`;

    const tempo = document.createElement('span');
    tempo.className = 'checklist-tempo';
    tempo.textContent = `Inoperante há ${item.tempo}`;

    info.appendChild(tag);
    info.appendChild(veic);
    info.appendChild(tempo);

    label.appendChild(cb);
    label.appendChild(info);
    container.appendChild(label);
  });
}

// Abre o modal preenchido
function abrirModal(item) {
  const tipoStr = item.tipo.toUpperCase(); // GPS ou DVR
  
  const assunto = `${tipoStr} INOPERANTE - ${item.veiculo} - ${item.filial}`;
  const numOrdem = item.veiculo;
  const mensagem = `${tipoStr} INOPERANTE A ${item.tempo}`;

  document.getElementById('modal-assunto').value = assunto;
  document.getElementById('modal-ordem').value = numOrdem;
  document.getElementById('modal-mensagem').value = mensagem;

  document.getElementById('modal-checklist').classList.remove('hidden');
}

function fecharModal() {
  document.getElementById('modal-checklist').classList.add('hidden');
}

// Limpar a lista inteira
function limparChecklist() {
  if (confirm('Tem certeza que deseja limpar toda a lista de abertura?')) {
    salvarChecklistDB([]);
    renderChecklist();
  }
}
