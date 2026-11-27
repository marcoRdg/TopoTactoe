/**
 * @fileoverview Gerenciador de modos de partida (PvP vs PvE) para o TopoTacToe.
 * Controla o turno da IA, bloqueia cliques do usuário enquanto a IA calcula,
 * cancela timers pendentes em caso de reset e conecta os controles da UI.
 */

import { AIPlayer } from './AIPlayer.js';

export class MatchController {
  /**
   * @param {Object} params
   * @param {number} [params.size=3]
   * @param {'plane'|'cylinder'|'torus'|'klein'} [params.topology='torus']
   * @param {Function} params.getBoard - Retorna a instância atual de Board.
   * @param {Function} params.onExecutePlay - Executa processPlay(col, row) no main.js.
   * @param {Function} params.onRestartRequested - Executa restartGame() no main.js.
   * @param {Function} [params.onThinkingStateChange] - Notifica início/fim do turno da IA.
   * @param {Function} [params.onAiStats] - Recebe métricas da busca Minimax.
   * @param {'pvp'|'pve'} [params.initialMode='pve']
   * @param {'easy'|'medium'|'hard'} [params.initialDifficulty='hard']
   * @param {number} [params.initialAiPlayerId=2] - 1 (X) ou 2 (O).
   * @param {number} [params.aiDelayMs=300]
   */
  constructor({
    size = 3,
    topology = 'torus',
    getBoard,
    onExecutePlay,
    onRestartRequested,
    onThinkingStateChange = null,
    onAiStats = null,
    initialMode = 'pve',
    initialDifficulty = 'hard',
    initialAiPlayerId = 2,
    aiDelayMs = 300,
  }) {
    this.getBoard = getBoard;
    this.onExecutePlay = onExecutePlay;
    this.onRestartRequested = onRestartRequested;
    this.onThinkingStateChange = onThinkingStateChange;
    this.onAiStats = onAiStats;

    this.gameMode = initialMode;
    this.difficulty = initialDifficulty;
    this.aiPlayerId = initialAiPlayerId;
    this.humanPlayerId = initialAiPlayerId === 2 ? 1 : 2;
    this.aiDelayMs = aiDelayMs;

    this.isAiThinking = false;
    this.turnToken = 0;

    this.aiPlayer = new AIPlayer({
      size,
      topology,
      aiPlayerId: this.aiPlayerId,
      humanPlayerId: this.humanPlayerId,
      difficulty: this.difficulty,
    });
  }

  /**
   * Conecta os seletores HTML da barra de controles (se presentes no DOM).
   */
  bindUIControls({
    opponentSelectId = 'opponent-select',
    difficultyGroupId = 'ai-difficulty-group',
    difficultySelectId = 'difficulty-select',
    aiSideGroupId = 'ai-side-group',
    aiSideSelectId = 'ai-side-select',
  } = {}) {
    const opponentEl = document.getElementById(opponentSelectId);
    const difficultyGroupEl = document.getElementById(difficultyGroupId);
    const difficultyEl = document.getElementById(difficultySelectId);
    const aiSideGroupEl = document.getElementById(aiSideGroupId);
    const aiSideEl = document.getElementById(aiSideSelectId);

    const syncVisibility = () => {
      const displayValue = this.gameMode === 'pve' ? 'inline-flex' : 'none';
      if (difficultyGroupEl) difficultyGroupEl.style.display = displayValue;
      if (aiSideGroupEl) aiSideGroupEl.style.display = displayValue;
    };

    if (opponentEl) {
      opponentEl.value = this.gameMode;
      opponentEl.addEventListener('change', (e) => {
        this.gameMode = e.target.value;
        syncVisibility();
        this.onRestartRequested();
      });
    }

    if (difficultyEl) {
      difficultyEl.value = this.difficulty;
      difficultyEl.addEventListener('change', (e) => {
        this.difficulty = e.target.value;
        this.aiPlayer.configure({ difficulty: this.difficulty });
        this.onRestartRequested();
      });
    }

    if (aiSideEl) {
      aiSideEl.value = String(this.aiPlayerId);
      aiSideEl.addEventListener('change', (e) => {
        this.aiPlayerId = parseInt(e.target.value, 10);
        this.humanPlayerId = this.aiPlayerId === 2 ? 1 : 2;
        this.aiPlayer.configure({
          aiPlayerId: this.aiPlayerId,
          humanPlayerId: this.humanPlayerId,
        });
        this.onRestartRequested();
      });
    }

    syncVisibility();
  }

  /**
   * Sincroniza tamanho N e topologia quando o usuário altera o tabuleiro.
   */
  syncBoardConfig(size, topology) {
    this.aiPlayer.configure({ size, topology });
  }

  /**
   * Cancela qualquer jogada agendada da IA (chamado no restartGame).
   */
  cancelPendingTurn() {
    this.turnToken += 1;
    this._setThinking(false);
  }

  /**
   * Verifica se o jogador humano pode clicar no tabuleiro neste momento.
   */
  canHumanMove(currentPlayer, gameOver) {
    if (gameOver || this.isAiThinking) return false;
    if (this.gameMode === 'pve' && currentPlayer === this.aiPlayerId) return false;
    return true;
  }

  /**
   * Notifica mudança de turno; dispara a IA automaticamente se for a vez dela.
   */
  onTurnChanged(currentPlayer, gameOver) {
    if (
      this.gameMode === 'pve' &&
      !gameOver &&
      currentPlayer === this.aiPlayerId
    ) {
      this._scheduleAiTurn();
    }
  }

  _setThinking(state) {
    this.isAiThinking = state;
    if (typeof this.onThinkingStateChange === 'function') {
      this.onThinkingStateChange(state);
    }
  }

  _scheduleAiTurn() {
    const currentToken = ++this.turnToken;
    this._setThinking(true);

    setTimeout(() => {
      if (currentToken !== this.turnToken) return;

      const board = this.getBoard();
      const decision = this.aiPlayer.getBestMove(board);

      this._setThinking(false);

      if (decision && currentToken === this.turnToken) {
        if (typeof this.onAiStats === 'function') {
          this.onAiStats(decision.stats);
        }
        this.onExecutePlay(decision.col, decision.row);
      }
    }, this.aiDelayMs);
  }
}