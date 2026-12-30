/**
 * @fileoverview Estado e controles comuns aos renderizadores 2D e 3D (hover, Raio-X e tamanho do canvas).
 */

export class BaseRenderer {
  constructor(board, topology = 'torus') {
    this.board = board;
    this.topology = topology;
    this.hoveredCell = null;
    this.xrayEnabled = false;
  }

  static computeCanvasSize(verticalMargin = 120) {
    const available = Math.min(600, window.innerWidth - 24, window.innerHeight - verticalMargin);
    return Math.max(300, Math.floor(available / 3) * 3);
  }

  setXrayMode(enabled) {
    this.xrayEnabled = Boolean(enabled);
    this.draw();
  }

  setHover(cell) {
    const prev = this.hoveredCell;
    if (!prev && !cell) return;
    if (prev && cell && prev.col === cell.col && prev.row === cell.row) return;

    this.hoveredCell = cell;
    this.draw();
  }
}
