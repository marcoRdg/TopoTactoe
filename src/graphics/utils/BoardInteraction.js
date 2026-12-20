/**
 * @fileoverview Gerencia entrada do usuário sobre o tabuleiro (mouse em 2D/3D
 * com reflexão de cópias via `coords2D.js` e atalhos globais de teclado).
 */

import {
  isValidTilingBlock,
  getCopyTransforms,
  mapCellWithReflection,
} from './coords2D.js';

const TOPOLOGY_SHORTCUTS = {
  '1': 'plane',
  '2': 'cylinder',
  '3': 'mobius',
  '4': 'torus',
  '5': 'klein',
  '6': 'rp2',
};

export class BoardInteraction {
  constructor(container, callbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onMouseLeave = this._handleMouseLeave.bind(this);
    this._onClick = this._handleClick.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);

    this.container.addEventListener('mousemove', this._onMouseMove);
    this.container.addEventListener('mouseleave', this._onMouseLeave);
    this.container.addEventListener('click', this._onClick);
    window.addEventListener('keydown', this._onKeyDown);
  }

  /**
   * Converte um evento de mouse na célula lógica `{ col, row }` do tabuleiro.
   * No modo 2D valida o bloco no ladrilhamento 3×3 e desfaz reflexões não-orientáveis;
   * no modo 3D delega ao raycaster do renderizador.
   */
  resolveCellFromEvent(event) {
    const { renderer, board, currentMode, currentTopology } = this.callbacks.getState();
    if (!renderer) return null;

    if (currentMode === '2D') {
      const rect = renderer.canvas.getBoundingClientRect();
      const mouseX = event.clientX - rect.left;
      const mouseY = event.clientY - rect.top;

      if (mouseX < 0 || mouseY < 0 || mouseX >= rect.width || mouseY >= rect.height) {
        return null;
      }

      const cellSize = renderer.boardPixelSize / board.size;
      const dx = Math.floor(mouseX / renderer.boardPixelSize) - 1;
      const dy = Math.floor(mouseY / renderer.boardPixelSize) - 1;

      if (!isValidTilingBlock(currentTopology, dx, dy)) return null;

      const rawCol = Math.floor(mouseX / cellSize) % board.size;
      const rawRow = Math.floor(mouseY / cellSize) % board.size;
      const { invertX, invertY } = getCopyTransforms(currentTopology, dx, dy);

      return mapCellWithReflection(rawCol, rawRow, board.size, invertX, invertY);
    }

    return renderer.getGridIntersection(event);
  }

  _handleMouseMove(event) {
    const { renderer, board, currentMode, isXrayEnabled } = this.callbacks.getState();
    if (!renderer) return;

    const hit = this.resolveCellFromEvent(event);
    this.callbacks.onHoverCell(hit);

    const canHumanAct = this.callbacks.canHumanMove();
    if (!canHumanAct && !isXrayEnabled) {
      renderer.setHover(null);
      return;
    }

    renderer.setHover(hit);

    const isFreeCell = canHumanAct && hit && board.grid[hit.row][hit.col] === 0;
    this.container.style.cursor = isFreeCell
      ? 'pointer'
      : currentMode === '2D'
        ? 'default'
        : 'grab';
  }

  _handleMouseLeave() {
    const { renderer } = this.callbacks.getState();
    if (renderer) renderer.setHover(null);
    this.callbacks.onHoverCell(null);
  }

  _handleClick(event) {
    const { isPopoverOpen } = this.callbacks.getState();
    if (isPopoverOpen) {
      this.callbacks.onClosePopover();
      return;
    }
    if (!this.callbacks.canHumanMove()) return;

    const hit = this.resolveCellFromEvent(event);
    if (hit) this.callbacks.onPlayCell(hit.col, hit.row);
  }

  _handleKeyDown(event) {
    const { isPopoverOpen } = this.callbacks.getState();
    const key = event.key.toLowerCase();

    if (event.key === 'Escape' && isPopoverOpen) this.callbacks.onClosePopover();
    if (key === 'r') this.callbacks.onRestart();
    if (key === 'x') this.callbacks.onToggleXray();
    if (event.code === 'Space' && this.callbacks.canToggleFold()) {
      event.preventDefault();
      this.callbacks.onFoldToggle();
    }
    if (TOPOLOGY_SHORTCUTS[event.key]) {
      this.callbacks.onSelectTopology(TOPOLOGY_SHORTCUTS[event.key]);
    }
  }

  dispose() {
    this.container.removeEventListener('mousemove', this._onMouseMove);
    this.container.removeEventListener('mouseleave', this._onMouseLeave);
    this.container.removeEventListener('click', this._onClick);
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
