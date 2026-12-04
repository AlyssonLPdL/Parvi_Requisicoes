'use strict';

// Pega a lista salva no navegador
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
    if (!listaAtual.some(item => item.veiculo === v.veiculo)) {
      listaAtual.push({
        veiculo: v.veiculo,
        filial: v.filial,
        tipo: tipo, 
        tempo: v.tempoFormatado,
        horas: v.horas || 0 // NOVO: Salva o número exato para ordenar
      });
      adicionou = true;
    }
  }

  if (adicionou) {
    salvarChecklistDB(listaAtual);
  }
}

// Renderiza a lista visual na tela separada por filial
function renderChecklist() {
  const container = document.getElementById('checklist-lista');
  if (!container) return;
  
  const lista = getChecklist();
  container.innerHTML = '';

  if (lista.length === 0) {
    container.innerHTML = '<div class="vazio">Nenhum veículo aguardando abertura de chamado.</div>';
    return;
  }

  // Agrupa por filial
  const grupos = {};
  lista.forEach(item => {
    if (!grupos[item.filial]) grupos[item.filial] = [];
    grupos[item.filial].push(item);
  });

  // Pega as filiais em ordem alfabética
  const filiais = Object.keys(grupos).sort();

  filiais.forEach(filial => {
    // Título da Filial
    const header = document.createElement('h3');
    header.className = 'checklist-filial-header';
    header.textContent = `Filial ${filial}`;
    container.appendChild(header);

    // Ordena os itens da filial pelo maior tempo (horas decrescente)
    const itens = grupos[filial].sort((a, b) => (a.horas || 0) - (b.horas || 0));

    itens.forEach(item => {
      const div = document.createElement('div');
      div.className = 'checklist-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      // O checkbox agora só marca visualmente
      
      const info = document.createElement('div');
      info.className = 'checklist-item-info';

      const tag = document.createElement('span');
      tag.className = 'checklist-tag tag-' + item.tipo;
      tag.textContent = item.tipo;

      const veic = document.createElement('span');
      veic.className = 'checklist-veiculo';
      veic.textContent = item.veiculo;

      const tempo = document.createElement('span');
      tempo.className = 'checklist-tempo';
      tempo.textContent = `Inoperante há ${item.tempo}`;

      info.appendChild(tag);
      info.appendChild(veic);
      info.appendChild(tempo);

      // NOVO: Botão de Abrir Chamado à direita
      const btn = document.createElement('button');
      btn.className = 'btn btn-primario btn-pequeno';
      btn.style.marginLeft = 'auto'; // Empurra pro canto direito
      btn.textContent = 'Gerar Texto';
      btn.onclick = () => abrirModal(item);

      div.appendChild(cb);
      div.appendChild(info);
      div.appendChild(btn);
      
      container.appendChild(div);
    });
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
