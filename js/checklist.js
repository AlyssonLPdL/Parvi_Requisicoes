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
    if (!listaAtual.some(item => item.veiculo === v.veiculo && item.tipo === tipo)) {
      listaAtual.push({
        veiculo: v.veiculo,
        filial: v.filial,
        tipo: tipo, 
        tempo: v.tempoFormatado,
        horas: v.horas || 0,
        checked: false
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
      cb.onchange = (e) => {
        const list = getChecklist();
        list[item.originalIndex].checked = e.target.checked;
        salvarChecklistDB(list);
        if (typeof sincronizarChecklistComOCR === 'function') {
          sincronizarChecklistComOCR(list[item.originalIndex], e.target.checked);
        }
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
      
      // AQUI ESTAVA O ERRO: Faltava colocar os itens dentro do card (div)
      div.appendChild(cb);
      div.appendChild(info);
      div.appendChild(acoes);
      
      container.appendChild(div);
    });
  });
}

function removerDoChecklist(index) {
  const lista = getChecklist();
  const removido = lista[index];
  lista.splice(index, 1);
  if (removido && typeof removerChecklistDoOCR === 'function') removerChecklistDoOCR(removido);
  salvarChecklistDB(lista);
  renderChecklist();
}

function desmobilizarVeiculo(item) {
  if (!confirm(`Deseja mover o veículo ${item.veiculo} para a lista de Desmobilizados?`)) return;

  // 1. Pega o texto atual DIRETAMENTE do localStorage (que é a fonte da verdade)
  const ins = carregarInsumos();
  let textoVendidos = ins.vendidos.texto || '';
  
  let linhas = textoVendidos.split('\n').map(l => l.trim()).filter(l => l !== '');

  // 2. Verifica se o veículo já não está lá para não duplicar
  if (!linhas.includes(item.veiculo)) {
    linhas.push(item.veiculo);
    textoVendidos = linhas.join('\n');
    
    // 3. Salva a lista atualizada no localStorage
    const agora = Date.now();
    localStorage.setItem('gpsdvr_vendidos_v1', JSON.stringify({ texto: textoVendidos, ts: agora }));
    
    // 4. Atualiza a caixa de texto na tela de Insumos (caso você vá para lá)
    const elVendidos = document.getElementById('txt-vendidos');
    if (elVendidos) elVendidos.value = textoVendidos;
  }

  // 5. Remove o veículo do Checklist
  removerDoChecklist(item.originalIndex);
  
  setTimeout(() => alert(`Veículo ${item.veiculo} adicionado à lista de Vendidos/Desmob.`), 100);
}

function abrirModal(item) {
  const tipoStr = item.tipo.toUpperCase(); // GPS ou DVR
  
  // Define o texto correto baseado no tipo
  let statusInoperante = '';
  if (item.tipo === 'gps') {
    statusInoperante = 'SEM COMUNICAÇÃO';
  } else {
    statusInoperante = 'INOPERANTE';
  }

  const assunto = `${tipoStr} ${statusInoperante} - ${item.veiculo} - ${item.filial}`;
  const numOrdem = item.veiculo;
  const mensagem = `${tipoStr} ${statusInoperante} A ${item.tempo}`;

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
    if (typeof limparChecklistDoOCR === 'function') limparChecklistDoOCR();
    renderChecklist();
  }
}
