import { THEME } from '../utils/Theme.js';
import { TopologyRules } from '../../core/TopologyRules.js';

const GEODESIC_COLORS = {
  horizontal: '#38bdf8', // Ciano
  vertical: '#f43f5e',   // Coral
  diagMain: '#f59e0b',   // Âmbar
  diagAnti: '#a855f7',   // Violeta
};

export class Renderer2D {
  constructor(board, containerId, topology = 'torus') {
    this.hoveredCell = null;
    this.xrayEnabled = false;

    this.board = board;
    this.topology = topology;

    const availableSize = Math.min(600, window.innerWidth - 24, window.innerHeight - 120);
    const canvasSize = Math.max(300, Math.floor(availableSize / 3) * 3);

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'canvas-2d';
    this.canvas.width = canvasSize;
    this.canvas.height = canvasSize;

    this.ctx = this.canvas.getContext('2d');
    document.getElementById(containerId).appendChild(this.canvas);

    this.boardPixelSize = this.canvas.width / 3;

    this.draw();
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

  _getTilingBounds() {
    switch (this.topology) {
      case 'plane':
        return { startX: 0, endX: 0, startY: 0, endY: 0 };
      case 'cylinder':
        return { startX: -1, endX: 1, startY: 0, endY: 0 };
      case 'mobius':
        return { startX: 0, endX: 0, startY: -1, endY: 1 };
      default:
        return { startX: -1, endX: 1, startY: -1, endY: 1 };
    }
  }

  draw() {
    this.canvas.style.backgroundColor = THEME.boardBg;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    const { startX, endX, startY, endY } = this._getTilingBounds();
    const incidentGeodesics = this.xrayEnabled
      ? TopologyRules.getXRayGeodesics(this.board, this.hoveredCell, this.topology)
      : [];

    for (let dx = startX; dx <= endX; dx++) {
      for (let dy = startY; dy <= endY; dy++) {
        const isCenter = dx === 0 && dy === 0;
        const baseAlpha = isCenter ? 1.0 : THEME.ghostOpacity;
        this.ctx.globalAlpha = baseAlpha;

        const offsetX = (dx + 1) * this.boardPixelSize;
        const offsetY = (dy + 1) * this.boardPixelSize;

        const invertX =
          (this.topology === 'klein' ||
            this.topology === 'mobius' ||
            this.topology === 'rp2') &&
          dy !== 0;

        const invertY = this.topology === 'rp2' && dx !== 0;

        this.drawSingleBoard(
          offsetX,
          offsetY,
          invertX,
          invertY,
          isCenter,
          baseAlpha,
          incidentGeodesics
        );
      }
    }

    this.ctx.globalAlpha = 1.0;
  }

  drawSingleBoard(offsetX, offsetY, invertX, invertY, isCenter, baseAlpha, incidentGeodesics) {
    const n = this.board.size;
    const cellSize = this.boardPixelSize / n;

    // Destaque da célula sob o cursor
    if (
      this.hoveredCell &&
      (this.xrayEnabled || this.board.grid[this.hoveredCell.row][this.hoveredCell.col] === 0)
    ) {
      const visualCol = invertX ? n - 1 - this.hoveredCell.col : this.hoveredCell.col;
      const visualRow = invertY ? n - 1 - this.hoveredCell.row : this.hoveredCell.row;

      this.ctx.fillStyle = THEME.hoverColor;
      this.ctx.fillRect(
        offsetX + visualCol * cellSize,
        offsetY + visualRow * cellSize,
        cellSize,
        cellSize
      );
    }

    // Modo Raio-X: geodésicas ativas e ∈ E_S fornecidas pelo Model (TopologyRules)
    if (incidentGeodesics.length > 0) {
      this.ctx.save();
      this.ctx.lineCap = 'round';

      for (const geo of incidentGeodesics) {
        this.ctx.globalAlpha = geo.isThreat
          ? Math.min(1.0, baseAlpha * 0.92)
          : baseAlpha * 0.42;
        this.ctx.lineWidth = geo.isThreat
          ? Math.max(3.5, cellSize * 0.12)
          : Math.max(2.5, cellSize * 0.085);
        this.ctx.strokeStyle = GEODESIC_COLORS[geo.kind] || '#38bdf8';

        for (const step of geo.steps) {
          const visualCol = invertX ? n - 1 - step.col : step.col;
          const visualRow = invertY ? n - 1 - step.row : step.row;

          const cx = offsetX + visualCol * cellSize + cellSize / 2;
          const cy = offsetY + visualRow * cellSize + cellSize / 2;

          const mInDx = invertX ? -step.inDx : step.inDx;
          const mOutDx = invertX ? -step.outDx : step.outDx;
          const mInDy = invertY ? -step.inDy : step.inDy;
          const mOutDy = invertY ? -step.outDy : step.outDy;

          this.ctx.beginPath();
          this.ctx.moveTo(cx - mInDx * (cellSize / 2), cy - mInDy * (cellSize / 2));
          this.ctx.lineTo(cx + mOutDx * (cellSize / 2), cy + mOutDy * (cellSize / 2));
          this.ctx.stroke();
        }
      }
      this.ctx.restore();
    }

    // Linhas internas da grade
    this.ctx.strokeStyle = THEME.gridColor;
    this.ctx.lineWidth = THEME.gridWidth2D;
    this.ctx.beginPath();
    for (let i = 1; i < n; i++) {
      this.ctx.moveTo(offsetX + i * cellSize, offsetY);
      this.ctx.lineTo(offsetX + i * cellSize, offsetY + this.boardPixelSize);
      this.ctx.moveTo(offsetX, offsetY + i * cellSize);
      this.ctx.lineTo(offsetX + this.boardPixelSize, offsetY + i * cellSize);
    }
    this.ctx.stroke();

    // Contorno externo
    this.ctx.strokeStyle = isCenter ? THEME.centerBorderColor : THEME.ghostBorderColor;
    this.ctx.lineWidth = isCenter ? THEME.centerBorderWidth2D : 1;
    this.ctx.strokeRect(offsetX, offsetY, this.boardPixelSize, this.boardPixelSize);

    // Peças
    this.ctx.font = `${cellSize * 0.6}px sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const cellValue = this.board.grid[row][col];
        if (cellValue !== 0) {
          const pConfig = cellValue === 1 ? THEME.player1 : THEME.player2;
          this.ctx.fillStyle = pConfig.color;

          const visualCol = invertX ? n - 1 - col : col;
          const visualRow = invertY ? n - 1 - row : row;

          const centerX = offsetX + visualCol * cellSize + cellSize / 2;
          const centerY = offsetY + visualRow * cellSize + cellSize / 2;

          this.ctx.fillText(pConfig.symbol, centerX, centerY);
        }
      }
    }

    // Linha de Vitória
    if (this.board.winningPath) {
      this.ctx.strokeStyle = THEME.winLineColor;
      this.ctx.lineWidth = THEME.winLineWidth2D;
      this.ctx.lineCap = 'round';

      this.board.winningPath.forEach((step) => {
        const visualCol = invertX ? n - 1 - step.col : step.col;
        const visualRow = invertY ? n - 1 - step.row : step.row;

        const cx = offsetX + visualCol * cellSize + cellSize / 2;
        const cy = offsetY + visualRow * cellSize + cellSize / 2;

        const mInDx = invertX ? -step.inDx : step.inDx;
        const mOutDx = invertX ? -step.outDx : step.outDx;
        const mInDy = invertY ? -step.inDy : step.inDy;
        const mOutDy = invertY ? -step.outDy : step.outDy;

        const startX = cx - mInDx * (cellSize / 2);
        const startY = cy - mInDy * (cellSize / 2);
        const endX = cx + mOutDx * (cellSize / 2);
        const endY = cy + mOutDy * (cellSize / 2);

        this.ctx.beginPath();
        this.ctx.moveTo(startX, startY);
        this.ctx.lineTo(endX, endY);
        this.ctx.stroke();
      });
    }
  }

  destroy() {
    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}