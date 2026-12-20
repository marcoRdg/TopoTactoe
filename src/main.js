/**
 * @fileoverview Composition root do TopoTacToe: conecta estado da partida,
 * motor de IA, renderizadores 2D/3D, HUD e controlador de interações.
 */

import gsap from 'gsap';
import { Board } from './core/Board.js';
import { GameFlow } from './core/GameFlow.js';
import { MatchController } from './core/MatchController.js';
import { classifyHomology } from './core/Homology.js';
import { Renderer2D } from './graphics/modes/Renderer2D.js';
import { RendererMorph3D } from './graphics/modes/RendererMorph3D.js';
import { setTheme } from './graphics/utils/Theme.js';
import { BoardInteraction } from './graphics/utils/BoardInteraction.js';
import { HudController } from './ui/HudController.js';

// Estado global da partida
let currentSize = 3;
let board = new Board(currentSize);
let currentMode = '2D';
let currentTopology = 'torus';
let currentPlayer = 1;
let gameOver = false;
let lastWinner = null;
let lastWinPath = null;

const container = document.getElementById('game-container');
const hud = new HudController(currentTopology);

let renderer = new Renderer2D(board, 'game-container', currentTopology);
let overlayRenderer = null;

// ==============================================================================
// STATUS DE TURNO E VITÓRIA
// ==============================================================================
function renderVictoryStatus() {
  if (!lastWinner) return;
  const winnerInfo = hud.getPlayerInfo(lastWinner);
  const homologyTag = classifyHomology(lastWinPath, currentSize, currentTopology);

  hud.updateStatus(`Vitória de ${winnerInfo.label}!`, '#22c55e');
  hud.updateHomologyDisplay(currentTopology, homologyTag);
}

function updateTurnStatus() {
  if (gameOver) {
    if (lastWinner) {
      renderVictoryStatus();
    } else {
      hud.updateStatus('Empate! Espaço topológico saturado.', '#f59e0b');
    }
    return;
  }

  if (matchController.isAiThinking) {
    hud.setThinkingState(true);
    const aiInfo = hud.getPlayerInfo(matchController.aiPlayerId);
    hud.updateStatus(`IA analisando geodésicas (${aiInfo.label})...`, '#a855f7');
    return;
  }

  hud.setThinkingState(false);
  const activeInfo = hud.getPlayerInfo(currentPlayer);
  hud.updateStatus(`Vez do Jogador: ${activeInfo.label}`, activeInfo.color);
}

// ==============================================================================
// ORQUESTRADOR DE PARTIDA (PvP / PvE)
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
      if (!hud.isXrayEnabled) renderer.setHover(null);
      container.style.cursor = 'wait';
    } else if (!gameOver) {
      container.style.cursor = currentMode === '2D' ? 'default' : 'grab';
    }
    if (!gameOver) updateTurnStatus();
  },
  onAiStats: (stats) => hud.updateAiTelemetry(stats),
});

// ==============================================================================
// CICLO DE VIDA DOS RENDERIZADORES E FLUXO DO JOGO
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
  hud.setFoldButtonVisible(currentMode === 'MORPH');

  const instance =
    currentMode === 'MORPH'
      ? new RendererMorph3D(board, 'game-container', currentTopology)
      : new Renderer2D(board, 'game-container', currentTopology);

  if (instance?.setXrayMode) {
    instance.setXrayMode(hud.isXrayEnabled);
  }
  return instance;
}

// Reinicia tabuleiro, IA, renderizador e readouts da HUD para a configuração ativa
function restartGame() {
  matchController.cancelPendingTurn();
  matchController.syncBoardConfig(currentSize, currentTopology);
  hud.setThinkingState(false);

  board = new Board(currentSize);
  currentPlayer = 1;
  gameOver = false;
  lastWinner = null;
  lastWinPath = null;

  cleanupRenderers();
  renderer = createRenderer();
  animateCanvasTransition();
  updateTurnStatus();
  hud.updateTopologyTriggerUI(currentSize, currentTopology);
  hud.updateHomologyDisplay(currentTopology, null);
  hud.updateXrayHoverReadout(board, null, currentTopology);

  matchController.onTurnChanged(currentPlayer, gameOver);
}

// Finaliza a partida em vitória; em 2D cria um overlay 3D dobrando a superfície vencedora
function triggerVictory(winnerPlayer, winPath) {
  board.winningPath = winPath;
  gameOver = true;
  lastWinner = winnerPlayer;
  lastWinPath = winPath;
  hud.setThinkingState(false);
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
      overlayRenderer.setXrayMode(hud.isXrayEnabled);
    }

    gsap.to(renderer.canvas, { opacity: 0, duration: 0.7, ease: 'power2.out' });
    hud.setFoldButtonVisible(true);
  } else if (currentMode === 'MORPH' && !renderer.isFolded) {
    renderer.fold();
  }
}

// Aplica uma jogada válida, testa vitória/empate e alterna o turno
function processPlay(col, row) {
  if (gameOver || !board.makeMove(col, row, currentPlayer)) return;

  const winPath = GameFlow.checkWin(board, currentPlayer, currentTopology);
  if (winPath) {
    triggerVictory(currentPlayer, winPath);
    return;
  }

  if (board.isFull()) {
    gameOver = true;
    lastWinner = null;
    lastWinPath = null;
    hud.setThinkingState(false);
    renderer.draw();
    updateTurnStatus();
    return;
  }

  currentPlayer = currentPlayer === 1 ? 2 : 1;
  renderer.draw();
  hud.updateXrayHoverReadout(board, renderer?.hoveredCell || null, currentTopology);
  updateTurnStatus();
  matchController.onTurnChanged(currentPlayer, gameOver);
}

function toggleXray() {
  hud.toggleXrayPanel(null, (enabled) => {
    if (renderer?.setXrayMode) renderer.setXrayMode(enabled);
    if (overlayRenderer?.setXrayMode) overlayRenderer.setXrayMode(enabled);
    hud.updateXrayHoverReadout(board, renderer?.hoveredCell || null, currentTopology);
  });
}

function toggleFold() {
  if (overlayRenderer) {
    overlayRenderer.toggleFold();
  } else if (currentMode === 'MORPH') {
    renderer.toggleFold();
  }
}

// ==============================================================================
// CONEXÃO DE HUD, INTERAÇÕES E INICIALIZAÇÃO
// ==============================================================================
hud.bindControls({
  onSelectTopology: (selectedTopo) => {
    if (selectedTopo !== currentTopology) {
      currentTopology = selectedTopo;
      restartGame();
    }
  },
  onChangeMode: (mode) => {
    currentMode = mode;
    cleanupRenderers();
    renderer = createRenderer();
    animateCanvasTransition();
  },
  onChangeSize: (size) => {
    currentSize = size;
    restartGame();
  },
  onChangeOpponent: (opponent) => {
    matchController.gameMode = opponent;
    hud.animateAiDrawer(opponent === 'pve');
    restartGame();
  },
  onChangeDifficulty: (difficulty) => {
    matchController.difficulty = difficulty;
    matchController.aiPlayer.configure({ difficulty });
    restartGame();
  },
  onChangeAiSide: (aiId) => {
    matchController.aiPlayerId = aiId;
    matchController.humanPlayerId = aiId === 2 ? 1 : 2;
    matchController.aiPlayer.configure({
      aiPlayerId: matchController.aiPlayerId,
      humanPlayerId: matchController.humanPlayerId,
    });
    restartGame();
  },
  onChangeTheme: (theme) => {
    setTheme(theme);
    document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
    hud.applyPageTheme();
    updateTurnStatus();
    if (renderer) renderer.draw();
    if (overlayRenderer) overlayRenderer.draw();
  },
  onToggleXray: toggleXray,
  onToggleFold: toggleFold,
  onRestart: restartGame,
});

new BoardInteraction(container, {
  getState: () => ({
    renderer,
    board,
    currentMode,
    currentTopology,
    isXrayEnabled: hud.isXrayEnabled,
    isPopoverOpen: hud.isPopoverOpen,
  }),
  canHumanMove: () => matchController.canHumanMove(currentPlayer, gameOver),
  canToggleFold: () => hud.canToggleFold(),
  onHoverCell: (cell) => hud.updateXrayHoverReadout(board, cell, currentTopology),
  onPlayCell: (col, row) => processPlay(col, row),
  onClosePopover: () => hud.toggleTopologyPopover(false),
  onRestart: restartGame,
  onToggleXray: toggleXray,
  onFoldToggle: toggleFold,
  onSelectTopology: (topo) => hud.selectTopologyCard(topo),
});

hud.applyPageTheme();
hud.updateTopologyTriggerUI(currentSize, currentTopology);
hud.updateHomologyDisplay(currentTopology, null);
hud.updateXrayHoverReadout(board, null, currentTopology);
updateTurnStatus();
