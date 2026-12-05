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
        horas: v.horas || 0,
        checked: false // NOVO: Salva se está marcado ou não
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
  lista.forEach((item, index) => {
    if (!grupos[item.filial]) grupos[item.filial] = [];
    grupos[item.filial].push({ ...item, originalIndex: index });
  });

  const filiais = Object.keys(grupos).sort();

  filiais.forEach(filial => {
    const header = document.createElement('h3');
    header.className = 'checklist-filial-header';
    header.textContent = `Filial ${filial}`;
    container.appendChild(header);

    const itens = grupos[filial].sort((a, b) => (a.horas || 0) - (b.horas || 0));

    itens.forEach(item => {
      const div = document.createElement('div');
      div.className = 'checklist-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.checked || false;
      
      // Salva o estado do checkbox
      cb.onchange = (e) => {
        const list = getChecklist();
        list[item.originalIndex].checked = e.target.checked;
        salvarChecklistDB(list);
      };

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

      const acoes = document.createElement('div');
      acoes.className = 'checklist-acoes';

      const btnDesmob = document.createElement('button');
      btnDesmob.className = 'btn btn-desmob btn-pequeno';
      btnDesmob.textContent = 'Desmob.';
      btnDesmob.title = 'Mover para Insumos > Vendidos/Desmob.';
      btnDesmob.onclick = () => desmobilizarVeiculo(item);

      const btnRemover = document.createElement('button');
      btnRemover.className = 'btn btn-perigo btn-pequeno';
      btnRemover.textContent = 'Remover';
      btnRemover.onclick = () => removerDoChecklist(item.originalIndex);

      const btn = document.createElement('button');
      btn.className = 'btn btn-primario btn-pequeno';
      btn.textContent = 'Gerar Texto';
      btn.onclick = () => abrirModal(item);

      acoes.appendChild(btnDesmob);
      acoes.appendChild(btnRemover);
      acoes.appendChild(btn);
      
      container.appendChild(div);
    });
  });
}

// Remove item específico
function removerDoChecklist(index) {
  const lista = getChecklist();
  lista.splice(index, 1);
  salvarChecklistDB(lista);
  renderChecklist();
}

function desmobilizarVeiculo(item) {
  if (!confirm(`Deseja mover o veículo ${item.veiculo} para a lista de Desmobilizados?`)) return;

  // 1. Pega o que já está na textarea de vendidos
  let textoVendidos = document.getElementById('txt-vendidos').value;
  let linhas = textoVendidos.split('\n').map(l => l.trim()).filter(l => l !== '');

  // 2. Verifica se já não está lá para não duplicar
  if (!linhas.includes(item.veiculo)) {
    linhas.push(item.veiculo);
    textoVendidos = linhas.join('\n');
    document.getElementById('txt-vendidos').value = textoVendidos;

    // 3. Salva individualmente no localStorage
    const agora = Date.now();
    localStorage.setItem('gpsdvr_vendidos_v1', JSON.stringify({ texto: textoVendidos, ts: agora }));
  }

  // 4. Remove do Checklist
  removerDoChecklist(item.originalIndex);

  // 5. Avisa o usuário
  setTimeout(() => alert(`Veículo ${item.veiculo} adicionado à lista de Vendidos/Desmob.`), 100);
}

// Salvar apenas um insumo específico
function salvarInsumoIndividual(tipo) {
  const agora = Date.now();
  let key = '';
  let texto = '';

  if (tipo === 'alocacao') {
    key = LS_KEY_ALOC;
    texto = document.getElementById('txt-alocacao').value;
  } else if (tipo === 'retidos') {
    key = LS_KEY_RET;
    texto = document.getElementById('txt-retidos').value;
  } else if (tipo === 'motoristas') {
    key = LS_KEY_MOT;
    texto = document.getElementById('txt-motoristas').value;
  } else if (tipo === 'vendidos') {
    key = LS_KEY_VEND;
    texto = document.getElementById('txt-vendidos').value;
  }

  if (key) {
    localStorage.setItem(key, JSON.stringify({ texto: texto, ts: agora }));
    renderInsumos(); // Atualiza os avisos de validade na tela
  }
}

// Abre o modal preenchido
function abrirModal(item) {
  const tipoStr = item.tipo.toUpperCase(); 
  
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

function limparChecklist() {
  if (confirm('Tem certeza que deseja limpar toda a lista de abertura?')) {
    salvarChecklistDB([]);
    renderChecklist();
  }
}
