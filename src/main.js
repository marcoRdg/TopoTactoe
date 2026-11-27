import gsap from 'gsap';
import { Board } from './core/Board.js';
import { GameFlow } from './core/GameFlow.js';
import { MatchController } from './core/MatchController.js';
import { AIPlayer } from './core/AIPlayer.js';
import { TopologyRules, XRAY_CONFIG } from './core/TopologyRules.js';
import { Renderer2D } from './graphics/modes/Renderer2D.js';
import { Renderer3D } from './graphics/modes/Renderer3D.js';
import { RendererMorph3D } from './graphics/modes/RendererMorph3D.js';
import { THEME, setTheme } from './graphics/utils/Theme.js';

// ==============================================================================
// 1. METADADOS TOPOLÓGICOS PARA OS 6 CARDS INTERATIVOS
// ==============================================================================
const TOPOLOGY_META = {
  plane: { name: 'Plano (D²)'},
  cylinder: { name: 'Cilindro (S¹×I)' },
  mobius: { name: 'Faixa de Möbius (M²)' },
  torus: { name: 'Toro (T²)' },
  klein: { name: 'Garrafa de Klein (K)' },
  rp2: { name: 'Plano Projetivo (ℝP²)' },
};

const HOMOLOGY_GROUP_META = {
  plane: 'H₁(D²; ℤ) = 0 (contraível)',
  cylinder: 'H₁(S¹×I; ℤ) ≅ ℤ',
  mobius: 'H₁(M²; ℤ) ≅ ℤ',
  torus: 'H₁(T²; ℤ) ≅ ℤ ⊕ ℤ',
  klein: 'H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ',
  rp2: 'H₁(ℝP²; ℤ) ≅ ℤ₂',
};

// ==============================================================================
// 2. CLASSIFICADOR ALGÉBRICO DE HOMOLOGIA H_1(S; Z)
// ==============================================================================
function wrapStep(delta, n) {
  if (delta > 1) return delta - n;
  if (delta < -1) return delta + n;
  return delta;
}

function classifyHomology(winPath, size, topology) {
  if (!Array.isArray(winPath) || winPath.length === 0) return '';

  const pts = winPath.map((cell) => ({
    x: cell.col !== undefined ? cell.col : cell.x,
    y: cell.row !== undefined ? cell.row : cell.y,
  }));

  if (topology === 'plane') {
    return 'Ciclo relativo em ∂D² · H₁(D²) = 0';
  }

  let sumDx = 0;
  let sumDy = 0;
  let seamCrossX = 0;
  let seamCrossY = 0;

  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const rawDx = next.x - curr.x;
    const rawDy = next.y - curr.y;

    if (Math.abs(rawDx) > 1) seamCrossX += 1;
    if (Math.abs(rawDy) > 1) seamCrossY += 1;

    sumDx += wrapStep(rawDx, size);
    sumDy += wrapStep(rawDy, size);
  }

  if (topology === 'cylinder') {
    const p = Math.abs(Math.round(sumDx / size));
    return p > 0
      ? `Homologia ${p} ∈ H₁(S¹×I; ℤ) ≅ ℤ`
      : 'Ciclo relativo 0 ∈ H₁(S¹×I; ℤ) (borda a borda)';
  }

  if (topology === 'mobius') {
    if (seamCrossY === 0 && pts[0].y === pts[pts.length - 1].y) {
      return 'Ciclo relativo 0 ∈ H₁(M²; ℤ) (borda a borda)';
    }
    const isTwistedDiagonal = pts[0].x !== pts[pts.length - 1].x;
    const winding = isTwistedDiagonal ? 2 : 1;
    return `Homologia ${winding} ∈ H₁(M²; ℤ) ≅ ℤ`;
  }

  if (topology === 'torus') {
    let p = Math.round(sumDx / size);
    let q = Math.round(sumDy / size);
    if (p < 0 || (p === 0 && q < 0)) {
      p = -p;
      q = -q;
    }
    return `Homologia (${p}, ${q}) ∈ H₁(T²; ℤ)`;
  }

  if (topology === 'klein') {
    // H_1(K; Z) ≅ Z_2 (torção horizontal) ⊕ Z (gerador livre vertical)
    const isHorizontal = pts.every((pt) => pt.y === pts[0].y);
    const isVertical = pts.every((pt) => pt.x === pts[0].x);

    if (isHorizontal) {
      return 'Homologia (1, 0) ∈ H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ';
    }
    if (isVertical) {
      return 'Homologia (0, 1) ∈ H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ';
    }
    const torsionP = seamCrossX % 2;
    const freeQ = seamCrossY > 0 ? 2 : 1;
    return `Homologia (${torsionP}, ${freeQ}) ∈ H₁(K; ℤ) ≅ ℤ₂ ⊕ ℤ`;
  }

  if (topology === 'rp2') {
    return 'Homologia 1 ∈ H₁(ℝP²; ℤ) ≅ ℤ₂';
  }

  return '';
}

// ==============================================================================
// 3. ESTADO GLOBAL DA PARTIDA E RENDERIZAÇÃO
// ==============================================================================
let currentSize = 3;
let board = new Board(currentSize);
let currentMode = '2D';
let currentTopology = 'torus';
let currentPlayer = 1;
let gameOver = false;
let lastWinner = null;
let lastWinPath = null;
let isPopoverOpen = false;
let isXrayEnabled = false;

const container = document.getElementById('game-container');
const statusPill = document.getElementById('status-pill');
const statusDot = document.getElementById('status-dot');
const statusBar = document.getElementById('status-bar');
const foldBtn = document.getElementById('fold-btn');
const restartBtn = document.getElementById('restart-btn');

const xrayBtn = document.getElementById('xray-btn');
const xrayPanel = document.getElementById('xray-panel');
const xrayGeodesicEl = document.getElementById('xray-geodesic-info');
const telemetryEl = document.getElementById('ai-telemetry');
const homologyEl = document.getElementById('homology-telemetry');

const topoTrigger = document.getElementById('topology-trigger');
const topoPopover = document.getElementById('topology-popover');
const aiDrawer = document.getElementById('ai-drawer');

let renderer = new Renderer2D(board, 'game-container', currentTopology);
let overlayRenderer = null;

// ==============================================================================
// 4. STATUS VISUAL, PAINEL RAIO-X / HOMOLOGIA E FEEDBACK DA IA
// ==============================================================================
function getPlayerInfo(player) {
  if (player === 1) {
    const name = THEME.player1?.name || 'Vermelho';
    const color = THEME.player1?.color || THEME.player1?.hex || '#ff7777';
    return { label: `X (${name})`, color };
  }
  const name = THEME.player2?.name || 'Azul';
  const color = THEME.player2?.color || THEME.player2?.hex || '#7799ff';
  return { label: `O (${name})`, color };
}

function updateStatus(text, accentColor = '#cccccc') {
  statusBar.innerText = text;
  statusDot.style.backgroundColor = accentColor;
  statusDot.style.color = accentColor;
}

function updateHomologyDisplay(winHomology = null) {
  if (!homologyEl) return;
  if (winHomology) {
    homologyEl.innerText = `Ciclo Vencedor · ${winHomology}`;
  } else {
    homologyEl.innerText = `${HOMOLOGY_GROUP_META[currentTopology]} · Aguardando ciclo`;
  }
}

function updateXrayHoverReadout(cell) {
  if (!xrayGeodesicEl) return;

  const activeGeodesics = TopologyRules.getXRayGeodesics(
    board,
    cell,
    currentTopology
  );

  if (!cell) {
    if (XRAY_CONFIG.includePlacedPieces && activeGeodesics.length > 0) {
      const label = XRAY_CONFIG.onlyWinnable ? 'trajetórias vencíveis ativas' : 'geodésicas ativas';
      xrayGeodesicEl.innerText = `Raio-X · ${activeGeodesics.length} ${label}`;
    } else {
      xrayGeodesicEl.innerText = 'Raio-X · Passe o cursor sobre uma célula';
    }
    return;
  }

  const totalIncident = TopologyRules.getIncidentGeodesics(
    cell.col,
    cell.row,
    currentSize,
    currentTopology
  ).length;

  if (XRAY_CONFIG.onlyWinnable) {
    xrayGeodesicEl.innerText =
      `Célula (${cell.col}, ${cell.row}) · ${activeGeodesics.length}/${totalIncident} trajetórias vencíveis`;
  } else {
    xrayGeodesicEl.innerText =
      `Célula (${cell.col}, ${cell.row}) · deg(v) = ${totalIncident} geodésicas incidentes`;
  }
}

function toggleXrayPanel(forceState = null) {
  isXrayEnabled = forceState !== null ? forceState : !isXrayEnabled;

  if (xrayBtn) {
    xrayBtn.classList.toggle('is-toggled', isXrayEnabled);
    xrayBtn.setAttribute('aria-pressed', String(isXrayEnabled));
  }

  if (renderer?.setXrayMode) renderer.setXrayMode(isXrayEnabled);
  if (overlayRenderer?.setXrayMode) overlayRenderer.setXrayMode(isXrayEnabled);
  updateXrayHoverReadout(renderer?.hoveredCell || null);

  if (!xrayPanel) return;

  gsap.killTweensOf(xrayPanel);
  if (isXrayEnabled) {
    gsap.set(xrayPanel, { display: 'flex' });
    gsap.fromTo(
      xrayPanel,
      { opacity: 0, y: -6 },
      { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }
    );
  } else {
    gsap.to(xrayPanel, {
      opacity: 0,
      y: -6,
      duration: 0.2,
      ease: 'power2.in',
      onComplete: () => {
        if (!isXrayEnabled) gsap.set(xrayPanel, { display: 'none' });
      },
    });
  }
}

function renderVictoryStatus() {
  if (!lastWinner) return;
  const winnerInfo = getPlayerInfo(lastWinner);
  const homologyTag = classifyHomology(lastWinPath, currentSize, currentTopology);

  updateStatus(`Vitória de ${winnerInfo.label}!`, '#22c55e');
  updateHomologyDisplay(homologyTag);
}

function updateTurnStatus() {
  if (gameOver) {
    if (lastWinner) {
      renderVictoryStatus();
    } else {
      updateStatus('Empate! Espaço topológico saturado.', '#f59e0b');
    }
    return;
  }

  if (matchController && matchController.isAiThinking) {
    statusPill.classList.add('is-thinking');
    const aiInfo = getPlayerInfo(matchController.aiPlayerId);
    updateStatus(`IA analisando geodésicas (${aiInfo.label})...`, '#a855f7');
    return;
  }

  statusPill.classList.remove('is-thinking');
  const activeInfo = getPlayerInfo(currentPlayer);
  updateStatus(`Vez do Jogador: ${activeInfo.label}`, activeInfo.color);
}

// ==============================================================================
// 5. ORQUESTRADOR DE PARTIDA (PvP / PvE)
// ==============================================================================
const matchController = new MatchController({
  size: currentSize,
  topology: currentTopology,
  initialMode: 'pve',
  initialDifficulty: 'hard',
  initialAiPlayerId: 2,
  aiDelayMs: 320,
  getBoard: () => board,
  onExecutePlay: (col, row) => processPlay(col, row),
  onRestartRequested: () => restartGame(),
  onThinkingStateChange: (isThinking) => {
    if (isThinking && renderer) {
      if (!isXrayEnabled) renderer.setHover(null);
      container.style.cursor = 'wait';
    } else if (!gameOver) {
      container.style.cursor = currentMode === '2D' ? 'default' : 'grab';
    }
    if (!gameOver) {
      updateTurnStatus();
    }
  },
  onAiStats: (stats) => {
    if (telemetryEl) {
      telemetryEl.innerText =
        `IA (${stats.difficulty}) · Linhas: ${stats.hyperedgeCount} · ` +
        `Nós: ${stats.nodesVisited} · Podas α-β: ${stats.alphaBetaCutoffs} · ${stats.elapsedMs}ms`;
    }
  },
});

// ==============================================================================
// 6. CICLO DE VIDA DOS RENDERIZADORES
// ==============================================================================
function animateCanvasTransition() {
  const targetCanvas = renderer?.canvas || renderer?.renderer?.domElement;
  if (!targetCanvas) return;

  gsap.fromTo(
    targetCanvas,
    { opacity: 0.25 },
    { opacity: 1, duration: 0.3, ease: 'power2.out' }
  );
}

function cleanupRenderers() {
  if (overlayRenderer) {
    overlayRenderer.destroy();
    overlayRenderer = null;
  }
  if (renderer) {
    renderer.destroy();
    renderer = null;
  }
}

function createRenderer() {
  foldBtn.style.display = currentMode === 'MORPH' ? 'inline-flex' : 'none';

  let instance;
  if (currentMode === '3D') {
    instance = new Renderer3D(board, 'game-container', currentTopology);
  } else if (currentMode === 'MORPH') {
    instance = new RendererMorph3D(board, 'game-container', currentTopology);
  } else {
    instance = new Renderer2D(board, 'game-container', currentTopology);
  }

  if (instance?.setXrayMode) {
    instance.setXrayMode(isXrayEnabled);
  }
  return instance;
}

function restartGame() {
  matchController.cancelPendingTurn();
  matchController.syncBoardConfig(currentSize, currentTopology);
  statusPill.classList.remove('is-thinking');

  board = new Board(currentSize);
  currentPlayer = 1;
  gameOver = false;
  lastWinner = null;
  lastWinPath = null;

  cleanupRenderers();
  renderer = createRenderer();
  animateCanvasTransition();
  updateTurnStatus();
  updateTopologyTriggerUI();
  updateHomologyDisplay(null);
  updateXrayHoverReadout(null);

  matchController.onTurnChanged(currentPlayer, gameOver);
}

function triggerVictory(winnerPlayer, winPath) {
  board.winningPath = winPath;
  gameOver = true;
  lastWinner = winnerPlayer;
  lastWinPath = winPath;
  statusPill.classList.remove('is-thinking');
  renderer.setHover(null);
  renderer.draw();
  container.style.cursor = 'default';

  renderVictoryStatus();

  if (currentMode === '2D') {
    overlayRenderer = new RendererMorph3D(board, 'game-container', currentTopology, {
      isOverlay: true,
      canvasSize: renderer.canvas.width,
    });
    if (overlayRenderer?.setXrayMode) {
      overlayRenderer.setXrayMode(isXrayEnabled);
    }

    gsap.to(renderer.canvas, {
      opacity: 0,
      duration: 0.7,
      ease: 'power2.out',
    });

    foldBtn.style.display = 'inline-flex';
  } else if (currentMode === 'MORPH' && !renderer.isFolded) {
    renderer.fold();
  }
}

function processPlay(col, row) {
  if (gameOver) return;

  if (board.makeMove(col, row, currentPlayer)) {
    const winPath = GameFlow.checkWin(board, currentPlayer, currentTopology);

    if (winPath) {
      triggerVictory(currentPlayer, winPath);
      return;
    }

    if (board.isFull()) {
      gameOver = true;
      lastWinner = null;
      lastWinPath = null;
      statusPill.classList.remove('is-thinking');
      renderer.draw();
      updateTurnStatus();
      return;
    }

    currentPlayer = currentPlayer === 1 ? 2 : 1;
    renderer.draw();
    updateXrayHoverReadout(renderer?.hoveredCell || null);
    updateTurnStatus();

    matchController.onTurnChanged(currentPlayer, gameOver);
  }
}

// ==============================================================================
// 7. RESOLUÇÃO DE CÉLULA 2D / 3D (INCLUINDO MÖBIUS E RP^2)
// ==============================================================================
function resolveCellFromEvent(event) {
  if (!renderer) return null;

  if (currentMode === '2D') {
    const rect = renderer.canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    if (mouseX < 0 || mouseY < 0 || mouseX >= rect.width || mouseY >= rect.height) {
      return null;
    }

    const cellSize = renderer.boardPixelSize / board.size;
    const blockX = Math.floor(mouseX / renderer.boardPixelSize);
    const blockY = Math.floor(mouseY / renderer.boardPixelSize);

    if (currentTopology === 'plane' && (blockX !== 1 || blockY !== 1)) return null;
    if (currentTopology === 'cylinder' && blockY !== 1) return null;
    if (currentTopology === 'mobius' && blockX !== 1) return null;

    let col = Math.floor(mouseX / cellSize) % board.size;
    let row = Math.floor(mouseY / cellSize) % board.size;

    // Reflexão horizontal nas cópias superior/inferior (Klein, Möbius e RP²)
    if ((currentTopology === 'klein' || currentTopology === 'mobius' || currentTopology === 'rp2') && blockY !== 1) {
      col = (board.size - 1) - col;
    }

    // Reflexão vertical nas cópias esquerda/direita (RP²)
    if (currentTopology === 'rp2' && blockX !== 1) {
      row = (board.size - 1) - row;
    }

    return { col, row };
  }

  return renderer.getGridIntersection(event);
}

container.addEventListener('mousemove', (event) => {
  if (!renderer) return;

  const hit = resolveCellFromEvent(event);
  updateXrayHoverReadout(hit);

  const canHumanAct = matchController.canHumanMove(currentPlayer, gameOver);
  if (!canHumanAct && !isXrayEnabled) {
    renderer.setHover(null);
    return;
  }

  renderer.setHover(hit);

  const isFreeCell = canHumanAct && hit && board.grid[hit.row][hit.col] === 0;
  container.style.cursor = isFreeCell ? 'pointer' : currentMode === '2D' ? 'default' : 'grab';
});

container.addEventListener('mouseleave', () => {
  if (renderer) renderer.setHover(null);
  updateXrayHoverReadout(null);
});

container.addEventListener('click', (event) => {
  if (isPopoverOpen) {
    toggleTopologyPopover(false);
    return;
  }
  if (!matchController.canHumanMove(currentPlayer, gameOver)) return;

  const hit = resolveCellFromEvent(event);
  if (hit) processPlay(hit.col, hit.row);
});

// ==============================================================================
// 8. ANIMAÇÕES GSAP DA HUD E EVENTOS
// ==============================================================================
function updateTopologyTriggerUI() {
  const activeCard = document.querySelector(`.topo-card[data-topology="${currentTopology}"]`);
  const iconSlot = document.getElementById('active-topo-icon');
  const nameSlot = document.getElementById('active-topo-name');
  const metaSlot = document.getElementById('active-topo-meta');

  if (activeCard && iconSlot) {
    const svgClone = activeCard.querySelector('svg').cloneNode(true);
    svgClone.removeAttribute('width');
    svgClone.removeAttribute('height');
    svgClone.style.width = '100%';
    svgClone.style.height = '100%';
    iconSlot.innerHTML = '';
    iconSlot.appendChild(svgClone);
  }

  const edgeCount = AIPlayer.buildHyperedges(currentSize, currentTopology).length;
  const meta = TOPOLOGY_META[currentTopology];
  if (nameSlot) nameSlot.innerText = meta.name;
  if (metaSlot) {
    metaSlot.innerText = meta.info ? `${meta.info} · ${edgeCount} linhas` : `${edgeCount} linhas`;
  }
}

function toggleTopologyPopover(forceState = null) {
  isPopoverOpen = forceState !== null ? forceState : !isPopoverOpen;
  topoTrigger.setAttribute('aria-expanded', String(isPopoverOpen));

  if (isPopoverOpen) {
    topoPopover.classList.add('is-open');
    gsap.set(topoPopover, { visibility: 'visible' });
    gsap.to(topoPopover, {
      opacity: 1,
      scale: 1,
      y: 0,
      duration: 0.28,
      ease: 'back.out(1.4)',
    });
  } else {
    topoPopover.classList.remove('is-open');
    gsap.to(topoPopover, {
      opacity: 0,
      scale: 0.92,
      y: -8,
      duration: 0.2,
      ease: 'power2.in',
      onComplete: () => {
        if (!isPopoverOpen) gsap.set(topoPopover, { visibility: 'hidden' });
      },
    });
  }
}

topoTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleTopologyPopover();
});

document.querySelectorAll('.topo-card').forEach((card) => {
  card.addEventListener('click', (e) => {
    e.stopPropagation();
    const selectedTopo = card.dataset.topology;
    document.querySelectorAll('.topo-card').forEach((c) => c.classList.remove('is-active'));
    card.classList.add('is-active');

    toggleTopologyPopover(false);
    if (selectedTopo !== currentTopology) {
      currentTopology = selectedTopo;
      restartGame();
    }
  });
});

function moveGlider(groupEl, targetBtn, animate = true) {
  const glider = groupEl.querySelector('.seg-glider');
  if (!glider || !targetBtn) return;

  const props = {
    x: targetBtn.offsetLeft - 3,
    width: targetBtn.offsetWidth,
  };

  if (animate) {
    gsap.to(glider, { ...props, duration: 0.32, ease: 'power3.out' });
  } else {
    gsap.set(glider, props);
  }
}

function bindSegmentedGroup(groupId, onSelect) {
  const groupEl = document.getElementById(groupId);
  if (!groupEl) return;

  const buttons = Array.from(groupEl.querySelectorAll('.seg-btn'));
  const initialActive = groupEl.querySelector('.seg-btn.is-active') || buttons[0];
  moveGlider(groupEl, initialActive, false);

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('is-active')) return;
      buttons.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      moveGlider(groupEl, btn, true);
      onSelect(btn.dataset);
    });
  });
}

function animateAiDrawer(isPve) {
  if (isPve) {
    gsap.set(aiDrawer, { display: 'inline-flex' });
    gsap.to(aiDrawer, {
      width: 'auto',
      opacity: 1,
      duration: 0.35,
      ease: 'power3.out',
      onComplete: () => {
        ['difficulty-group', 'ai-side-group'].forEach((id) => {
          const grp = document.getElementById(id);
          const active = grp?.querySelector('.seg-btn.is-active');
          if (grp && active) moveGlider(grp, active, false);
        });
      },
    });
  } else {
    gsap.to(aiDrawer, {
      width: 0,
      opacity: 0,
      duration: 0.25,
      ease: 'power2.inOut',
      onComplete: () => {
        gsap.set(aiDrawer, { display: 'none' });
      },
    });
  }
}

bindSegmentedGroup('view-group', ({ mode }) => {
  currentMode = mode;
  cleanupRenderers();
  renderer = createRenderer();
  animateCanvasTransition();
});

bindSegmentedGroup('size-group', ({ size }) => {
  currentSize = parseInt(size, 10);
  restartGame();
});

bindSegmentedGroup('opponent-group', ({ opponent }) => {
  matchController.gameMode = opponent;
  animateAiDrawer(opponent === 'pve');
  restartGame();
});

bindSegmentedGroup('difficulty-group', ({ difficulty }) => {
  matchController.difficulty = difficulty;
  matchController.aiPlayer.configure({ difficulty });
  restartGame();
});

bindSegmentedGroup('ai-side-group', ({ aiside }) => {
  const aiId = parseInt(aiside, 10);
  matchController.aiPlayerId = aiId;
  matchController.humanPlayerId = aiId === 2 ? 1 : 2;
  matchController.aiPlayer.configure({
    aiPlayerId: matchController.aiPlayerId,
    humanPlayerId: matchController.humanPlayerId,
  });
  restartGame();
});

bindSegmentedGroup('theme-group', ({ theme }) => {
  setTheme(theme);
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  applyPageTheme();
  updateTurnStatus();

  if (renderer) renderer.draw();
  if (overlayRenderer) overlayRenderer.draw();
});

if (xrayBtn) {
  xrayBtn.addEventListener('click', () => toggleXrayPanel());
}

foldBtn.addEventListener('click', () => {
  if (overlayRenderer) {
    overlayRenderer.toggleFold();
  } else if (currentMode === 'MORPH') {
    renderer.toggleFold();
  }
});

restartBtn.addEventListener('click', restartGame);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isPopoverOpen) toggleTopologyPopover(false);
  if (e.key.toLowerCase() === 'r') restartGame();
  if (e.key.toLowerCase() === 'x') toggleXrayPanel();
  if (e.code === 'Space' && foldBtn.style.display !== 'none') {
    e.preventDefault();
    foldBtn.click();
  }
  const topoShortcuts = {
    '1': 'plane',
    '2': 'cylinder',
    '3': 'mobius',
    '4': 'torus',
    '5': 'klein',
    '6': 'rp2',
  };
  if (topoShortcuts[e.key]) {
    const card = document.querySelector(`.topo-card[data-topology="${topoShortcuts[e.key]}"]`);
    if (card) card.click();
  }
});

window.addEventListener('resize', () => {
  ['theme-group', 'view-group', 'size-group', 'opponent-group', 'difficulty-group', 'ai-side-group'].forEach((id) => {
    const grp = document.getElementById(id);
    const active = grp?.querySelector('.seg-btn.is-active');
    if (grp && active) moveGlider(grp, active, false);
  });
});

function applyPageTheme() {
  document.body.style.backgroundColor = THEME.pageBg;
  document.body.style.color = THEME.textColor;
}

// Inicialização
applyPageTheme();
updateTopologyTriggerUI();
updateHomologyDisplay(null);
updateXrayHoverReadout(null);
updateTurnStatus();