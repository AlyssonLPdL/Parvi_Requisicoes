'use strict';

/* ===================== ABAS ===================== */
function ativarAba(nome) {
  document.querySelectorAll('.tab').forEach(b => {
    b.classList.toggle('ativo', b.dataset.tab === nome);
  });
  document.querySelectorAll('.painel').forEach(p => {
    p.hidden = (p.id !== 'painel-' + nome);
  });
  if (nome === 'insumos') renderInsumos();
  if (nome === 'checklist') renderChecklist();
  if (nome === 'consultas') {
    const input = document.getElementById('input-busca');
    if(input) { input.value = ''; setTimeout(() => input.focus(), 100); }
    const res = document.getElementById('resultado-busca');
    if(res) res.innerHTML = '';
  }
}

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => ativarAba(btn.dataset.tab));
});

/* ===================== INSUMOS ===================== */
function renderInsumos() {
  const ins = carregarInsumos();
  
  document.getElementById('txt-alocacao').value = ins.alocacao.texto;
  document.getElementById('txt-retidos').value  = ins.retidos.texto;
  document.getElementById('txt-motoristas').value = ins.motoristas.texto;
  document.getElementById('txt-vendidos').value = ins.vendidos.texto;

  const alarme = document.getElementById('alarme-insumos');
  const partes = [];
  
  const a1 = textoAlarmeInsumo('Alocação', ins.alocacao);
  const a2 = textoAlarmeInsumo('Retidos',  ins.retidos);
  const a3 = textoAlarmeInsumo('Motoristas', ins.motoristas);
  const a4 = textoAlarmeInsumo('Vendidos', ins.vendidos);

  if (a1) partes.push(a1);
  if (a2) partes.push(a2);
  if (a3) partes.push(a3);
  if (a4) partes.push(a4);

  if (partes.length) {
    alarme.hidden = false;
    alarme.textContent = partes.join(' • ');
    alarme.classList.toggle('vencido', ins.alocacao.vencido || ins.retidos.vencido || ins.motoristas.vencido || ins.vendidos.vencido);
  } else {
    alarme.hidden = true;
  }
}

// O botão "Salvar Tudo" agora chama a função global
const btnSalvarTodos = document.getElementById('btn-salvar-todos');
if (btnSalvarTodos) {
  btnSalvarTodos.addEventListener('click', () => {
    const aloc = document.getElementById('txt-alocacao').value;
    const ret  = document.getElementById('txt-retidos').value;
    const mot  = document.getElementById('txt-motoristas').value;
    const vend = document.getElementById('txt-vendidos').value;
    
    salvarInsumos(aloc, ret, mot, vend); // Função original que salva todos de uma vez
    
    const st = document.getElementById('status-insumos'); // Se tiver um span de status
    if(st) {
       st.textContent = 'Todos salvos em ' + new Date().toLocaleString('pt-BR');
       setTimeout(() => { st.textContent = ''; }, 4000);
    }
    renderInsumos();
    alert('Todos os insumos foram salvos com sucesso!');
  });
}

const btnSalvarInsumos = document.getElementById('btn-salvar-insumos');
if (btnSalvarInsumos) {
  btnSalvarInsumos.addEventListener('click', () => {
    const aloc = document.getElementById('txt-alocacao').value;
    const ret  = document.getElementById('txt-retidos').value;
    const mot  = document.getElementById('txt-motoristas') ? document.getElementById('txt-motoristas').value : '';
    const vend = document.getElementById('txt-vendidos') ? document.getElementById('txt-vendidos').value : '';
    
    salvarInsumos(aloc, ret, mot, vend);
    
    const st = document.getElementById('status-insumos');
    st.textContent = 'Salvos em ' + new Date().toLocaleString('pt-BR');
    setTimeout(() => { st.textContent = ''; }, 4000);
    renderInsumos();
  });
}

/* ===================== LAYOUT E PLANILHA ===================== */

// 1. Transformar Texto em Tabela Visual
function togglePlanilha(btn, idTextarea) {
  const textarea = document.getElementById(idTextarea);
  const divPreview = document.getElementById('view-' + idTextarea);
  
  if (divPreview.classList.contains('hidden')) {
    const texto = textarea.value.trim();
    if (!texto) { alert('Não há dados para visualizar.'); return; }

    const linhas = texto.split('\n').map(l => l.split('\t'));
    let html = '<table>';
    linhas.forEach((cols, index) => {
      html += '<tr>';
      const tag = index === 0 ? 'th' : 'td';
      cols.forEach(col => { html += `<${tag}>${col.trim()}</${tag}>`; });
      html += '</tr>';
    });
    html += '</table>';

    divPreview.innerHTML = html;
    divPreview.classList.remove('hidden');
    textarea.classList.add('hidden');
    btn.innerHTML = '📝 Texto';
  } else {
    divPreview.classList.add('hidden');
    textarea.classList.remove('hidden');
    btn.innerHTML = '📊 Planilha';
  }
}

// 2. Inicialização do Drag & Drop e Resize
document.addEventListener("DOMContentLoaded", () => {
  const grid = document.getElementById('insumos-grid');
  if (!grid) return;

  let draggedItem = null;

  // --- CONFIGURAÇÃO DO ARRASTE ---
  const cards = document.querySelectorAll('.insumo-card');
  cards.forEach(card => {
    // O card só pode ser arrastado se o clique começar no ícone (☰)
    card.setAttribute('draggable', 'false');
    const dragIcon = card.querySelector('.drag-icon');
    
    if (dragIcon) {
      dragIcon.setAttribute('draggable', 'true');
      
      dragIcon.addEventListener('dragstart', (e) => {
        draggedItem = card;
        setTimeout(() => card.classList.add('dragging'), 0);
      });

      dragIcon.addEventListener('dragend', () => {
        setTimeout(() => {
          if(draggedItem) draggedItem.classList.remove('dragging');
          draggedItem = null;
        }, 0);
      });
    }

    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (!draggedItem) return;
      
      const afterElement = getDragAfterElement(grid, e.clientX, e.clientY);
      if (afterElement == null) {
        grid.appendChild(draggedItem);
      } else {
        grid.insertBefore(draggedItem, afterElement);
      }
    });
  });

  function getDragAfterElement(container, x, y) {
    const draggableElements = [...container.querySelectorAll('.insumo-card:not(.dragging)')];
    return draggableElements.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offsetX = x - box.left - box.width / 2;
      const offsetY = y - box.top - box.height / 2;
      const offset = Math.abs(offsetX) + Math.abs(offsetY);

      if (offset < closest.offset) return { offset: offset, element: child };
      else return closest;
    }, { offset: Number.POSITIVE_INFINITY }).element;
  }

  // --- CONFIGURAÇÃO DO REDIMENSIONAMENTO (RESIZE) ---
  const resizers = document.querySelectorAll('.resizer');
  
  resizers.forEach(resizer => {
    resizer.addEventListener('mousedown', initResize);
  });

    function initResize(e) {
    e.preventDefault();
    e.stopPropagation();

    const resizer = e.target;
    const card = resizer.closest('.insumo-card');
    
    // getBoundingClientRect é mais preciso para tamanhos com borda
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = card.getBoundingClientRect().width;
    const startHeight = card.getBoundingClientRect().height;

    function doDrag(e) {
      if (resizer.classList.contains('resizer-r') || resizer.classList.contains('resizer-br')) {
        const newWidth = startWidth + (e.clientX - startX);
        if (newWidth >= 300) { // Respeita o min-width de 300px
          card.style.width = `${newWidth}px`;
          card.style.maxWidth = 'none'; // Libera o crescimento
        }
      }
      if (resizer.classList.contains('resizer-b') || resizer.classList.contains('resizer-br')) {
        const newHeight = startHeight + (e.clientY - startY);
        if (newHeight >= 200) { // Respeita o min-height de 200px
          card.style.height = `${newHeight}px`;
        }
      }
    }

    function stopDrag() {
      document.removeEventListener('mousemove', doDrag);
      document.removeEventListener('mouseup', stopDrag);
    }

    document.addEventListener('mousemove', doDrag);
    document.addEventListener('mouseup', stopDrag);
  }

/* ===================== PROCESSAMENTO ===================== */
function limparResultado(tipo) {
  const box = document.getElementById('result-' + tipo);
  if (!box) return null;
  box.innerHTML = '';
  return box;
}

// Função para o botão "Salvar" de cada card individual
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
    renderInsumos(); 
  }
}

// Função para o botão "Salvar Tudo" no topo da tela
function salvarTudoInsumos() {
  const aloc = document.getElementById('txt-alocacao').value;
  const ret  = document.getElementById('txt-retidos').value;
  const mot  = document.getElementById('txt-motoristas').value;
  const vend = document.getElementById('txt-vendidos').value;
  
  salvarInsumos(aloc, ret, mot, vend);
  renderInsumos();
  alert('Todos os insumos foram salvos!');
}

function processar(tipo) {
  const ins = carregarInsumos();
  if (ins.alocacao.vencido && !confirm('Alocação vencida. Processar mesmo assim?')) return;
  if (ins.retidos.vencido && !confirm('Retidos vencidos. Processar mesmo assim?')) return;

  const alocacao = parseAlocacao(ins.alocacao.texto);
  const retidos  = parseRetidos(ins.retidos.texto);
  const vendidos = parseRetidos(ins.vendidos.texto);

  if (!alocacao || alocacao.size === 0) {
    alert('Nenhum registro de alocação encontrado. Salve a alocação na aba Insumos.');
    return;
  }

  const veicTexto = document.getElementById('veic-' + tipo).value;
  const chamTexto = document.getElementById('cham-' + tipo).value;

  const veiculos = tipo === 'gps' ? parseGPS(veicTexto) : parseDVR(veicTexto);
  if (!veiculos.length) {
    alert('Nenhum veículo detectado na colagem.');
    return;
  }

  const chamados = parseChamados(chamTexto);
  const ctx = { alocacao, retidos, chamados, vendidos };
  const proc = tipo === 'gps' ? processarGPS : processarDVR;

  const resultados = veiculos.map(v => proc(v, ctx));

  const aprovados = resultados.filter(r => r.aprovado);
  if (aprovados.length > 0) {
    adicionarAoChecklist(aprovados, tipo);
  }

  const box = limparResultado(tipo);
  if (!box) return;
  
  renderResumo(box, resultados);
  renderCopys(box, resultados, tipo); 
  renderTabela(box, resultados, tipo);
  renderDownloads(box, resultados, tipo);
}

const btnGps = document.getElementById('btn-processar-gps');
if (btnGps) btnGps.addEventListener('click', () => processar('gps'));

const btnDvr = document.getElementById('btn-processar-dvr');
if (btnDvr) btnDvr.addEventListener('click', () => processar('dvr'));

/* ===================== INICIALIZAÇÃO ===================== */
document.addEventListener('DOMContentLoaded', () => {
  ativarAba('gps');
});
