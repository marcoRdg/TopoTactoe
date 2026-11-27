/**
 * @fileoverview Motor de Inteligência Artificial para o TopoTacToe.
 * Suporta 6 superfícies: 'plane', 'cylinder', 'mobius', 'torus', 'klein', 'rp2'.
 */

const WIN_SCORE = 1_000_000;

const TT_EXACT = 0;
const TT_LOWERBOUND = 1;
const TT_UPPERBOUND = 2;

export class AIPlayer {
  constructor({
    size = 3,
    topology = 'torus',
    aiPlayerId = 2,
    humanPlayerId = 1,
    difficulty = 'hard',
    maxDepth = null,
  } = {}) {
    this.size = size;
    this.topology = topology;
    this.aiPlayerId = aiPlayerId;
    this.humanPlayerId = humanPlayerId;
    this.difficulty = difficulty;
    this.customMaxDepth = maxDepth;

    this.hyperedges = AIPlayer.buildHyperedges(this.size, this.topology);
    this.cellDegrees = this._computeCellDegrees();
    this.zobristTable = this._initZobristTable();
    this.transpositionTable = new Map();

    this.lastSearchStats = {
      nodesVisited: 0,
      alphaBetaCutoffs: 0,
      ttHits: 0,
      depthReached: 0,
      evaluatedScore: 0,
      elapsedMs: 0,
      hyperedgeCount: this.hyperedges.length,
      difficulty: this.difficulty,
    };
  }

  configure({ size, topology, aiPlayerId, humanPlayerId, difficulty, maxDepth }) {
    let rebuildGraph = false;

    if (size !== undefined && size !== this.size) {
      this.size = size;
      rebuildGraph = true;
    }
    if (topology !== undefined && topology !== this.topology) {
      this.topology = topology;
      rebuildGraph = true;
    }
    if (aiPlayerId !== undefined) this.aiPlayerId = aiPlayerId;
    if (humanPlayerId !== undefined) this.humanPlayerId = humanPlayerId;
    if (difficulty !== undefined) this.difficulty = difficulty;
    if (maxDepth !== undefined) this.customMaxDepth = maxDepth;

    if (rebuildGraph) {
      this.hyperedges = AIPlayer.buildHyperedges(this.size, this.topology);
      this.cellDegrees = this._computeCellDegrees();
      this.zobristTable = this._initZobristTable();
    }

    this.transpositionTable.clear();
  }

  /**
   * Constrói a família de hiperarestas E_S traçando geodésicas discretas de
   * comprimento N no espaço quociente correspondente.
   */
  static buildHyperedges(size, topology) {
    const directions = [
      [1, 0],   // Direita
      [-1, 0],  // Esquerda
      [0, 1],   // Baixo
      [0, -1],  // Cima
      [1, 1],   // Diagonal (+1, +1)
      [-1, -1], // Diagonal (-1, -1)
      [1, -1],  // Diagonal (+1, -1)
      [-1, 1],  // Diagonal (-1, +1)
    ];

    const edgeMap = new Map();

    for (let y0 = 0; y0 < size; y0++) {
      for (let x0 = 0; x0 < size; x0++) {
        for (const [dx0, dy0] of directions) {
          let x = x0;
          let y = y0;
          let dx = dx0;
          let dy = dy0;

          const cells = new Set([y * size + x]);
          let valid = true;

          for (let step = 1; step < size; step++) {
            let nx = x + dx;
            let ny = y + dy;

            if (topology === 'plane') {
              if (nx < 0 || nx >= size || ny < 0 || ny >= size) {
                valid = false;
                break;
              }
            } else if (topology === 'cylinder') {
              if (ny < 0 || ny >= size) {
                valid = false;
                break;
              }
              nx = ((nx % size) + size) % size;
            } else if (topology === 'mobius') {
              // Bordas verticais (x) são abertas; horizontais (y) colam com torção
              if (nx < 0 || nx >= size) {
                valid = false;
                break;
              }
              if (ny < 0 || ny >= size) {
                ny = ((ny % size) + size) % size;
                nx = (size - 1) - nx;
                dx = -dx;
              }
            } else if (topology === 'torus') {
              nx = ((nx % size) + size) % size;
              ny = ((ny % size) + size) % size;
            } else if (topology === 'klein') {
              if (ny < 0 || ny >= size) {
                ny = ((ny % size) + size) % size;
                nx = (size - 1) - (((nx % size) + size) % size);
                dx = -dx;
              } else {
                nx = ((nx % size) + size) % size;
              }
            } else if (topology === 'rp2') {
              // Identificação antipodal em ambas as fronteiras
              const wrapX = nx < 0 || nx >= size;
              const wrapY = ny < 0 || ny >= size;
              nx = ((nx % size) + size) % size;
              ny = ((ny % size) + size) % size;

              if (wrapX) {
                ny = (size - 1) - ny;
                dy = -dy;
              }
              if (wrapY) {
                nx = (size - 1) - nx;
                dx = -dx;
              }
            }

            x = nx;
            y = ny;
            cells.add(y * size + x);
          }

          if (valid && cells.size === size) {
            const sorted = Array.from(cells).sort((a, b) => a - b);
            const key = sorted.join(',');
            if (!edgeMap.has(key)) {
              edgeMap.set(key, sorted);
            }
          }
        }
      }
    }

    return Array.from(edgeMap.values());
  }

  _computeCellDegrees() {
    const degrees = new Float64Array(this.size * this.size);
    for (const edge of this.hyperedges) {
      for (const idx of edge) {
        degrees[idx] += 1;
      }
    }
    return degrees;
  }

  _initZobristTable() {
    const totalCells = this.size * this.size;
    const table = Array.from({ length: totalCells }, () => [0n, 0n]);
    let seed = 0x9e3779b97f4a7c15n;

    const nextRand64 = () => {
      seed ^= seed >> 12n;
      seed ^= seed << 25n;
      seed ^= seed >> 27n;
      return (seed * 0x2545f4914f6cdd1dn) & 0xffffffffffffffffn;
    };

    for (let i = 0; i < totalCells; i++) {
      table[i][0] = nextRand64();
      table[i][1] = nextRand64();
    }
    return table;
  }

  _normalizeBoard(boardInput) {
    const grid = boardInput && boardInput.grid ? boardInput.grid : boardInput;
    const flat = new Int8Array(this.size * this.size);

    if (Array.isArray(grid[0])) {
      for (let r = 0; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          flat[r * this.size + c] = grid[r][c] || 0;
        }
      }
    } else {
      for (let i = 0; i < flat.length; i++) {
        flat[i] = grid[i] || 0;
      }
    }
    return flat;
  }

  _computeBoardHash(board) {
    let hash = 0n;
    for (let i = 0; i < board.length; i++) {
      if (board[i] === this.aiPlayerId) {
        hash ^= this.zobristTable[i][0];
      } else if (board[i] === this.humanPlayerId) {
        hash ^= this.zobristTable[i][1];
      }
    }
    return hash;
  }

  checkWinner(board) {
    const n = this.size;
    for (let i = 0; i < this.hyperedges.length; i++) {
      const edge = this.hyperedges[i];
      const first = board[edge[0]];
      if (first === 0) continue;

      let complete = true;
      for (let j = 1; j < n; j++) {
        if (board[edge[j]] !== first) {
          complete = false;
          break;
        }
      }
      if (complete) return first;
    }
    return 0;
  }

  _getRootCandidates(board, emptyIndices) {
    const n = this.size;
    const isEmpty = emptyIndices.length === n * n;

    if (isEmpty && this.difficulty === 'hard') {
      if (this.topology === 'torus') {
        const mid = Math.floor(n / 2);
        return [mid * n + mid];
      }
      if (this.topology === 'plane' || this.topology === 'rp2') {
        const half = Math.floor(n / 2);
        const orbits = [];
        for (let y = 0; y <= half; y++) {
          for (let x = y; x <= half; x++) {
            orbits.push(y * n + x);
          }
        }
        return orbits;
      }
      if (this.topology === 'mobius') {
        const half = Math.floor(n / 2);
        const orbits = [];
        for (let y = 0; y <= half; y++) {
          for (let x = 0; x <= half; x++) {
            orbits.push(y * n + x);
          }
        }
        return orbits;
      }
      if (this.topology === 'klein') {
        const half = Math.floor(n / 2);
        const orbits = [];
        for (let y = 0; y <= half; y++) {
          orbits.push(y * n + Math.floor(n / 2));
        }
        return orbits;
      }
    }

    return this._orderMoves(board, emptyIndices, true);
  }

  _orderMoves(board, candidates, isMaximizing) {
    const activeId = isMaximizing ? this.aiPlayerId : this.humanPlayerId;
    const opponentId = isMaximizing ? this.humanPlayerId : this.aiPlayerId;
    const scores = new Float64Array(candidates.length);

    for (let i = 0; i < candidates.length; i++) {
      const idx = candidates[i];
      let priority = this.cellDegrees[idx];

      board[idx] = activeId;
      if (this.checkWinner(board) === activeId) priority += 10000;
      board[idx] = opponentId;
      if (this.checkWinner(board) === opponentId) priority += 5000;
      board[idx] = 0;

      scores[i] = priority;
    }

    return candidates
      .map((idx, i) => ({ idx, priority: scores[i] }))
      .sort((a, b) => b.priority - a.priority)
      .map((item) => item.idx);
  }

  evaluateHeuristic(board) {
    const n = this.size;
    const ai = this.aiPlayerId;
    const human = this.humanPlayerId;
    const defensiveBias = 1.2;
    const degreeEpsilon = 0.05;

    let totalScore = 0;

    for (let i = 0; i < this.hyperedges.length; i++) {
      const edge = this.hyperedges[i];
      let aiCount = 0;
      let humanCount = 0;

      for (let j = 0; j < n; j++) {
        const cell = board[edge[j]];
        if (cell === ai) aiCount++;
        else if (cell === human) humanCount++;
      }

      if (aiCount > 0 && humanCount > 0) continue;

      if (aiCount > 0) {
        totalScore += Math.pow(10, aiCount);
      } else if (humanCount > 0) {
        totalScore -= defensiveBias * Math.pow(10, humanCount);
      }
    }

    for (let i = 0; i < board.length; i++) {
      if (board[i] === ai) {
        totalScore += degreeEpsilon * this.cellDegrees[i];
      } else if (board[i] === human) {
        totalScore -= degreeEpsilon * this.cellDegrees[i];
      }
    }

    return totalScore;
  }

  _resolveMaxDepth(emptyCount) {
    if (this.customMaxDepth !== null) return this.customMaxDepth;
    if (this.difficulty === 'easy') return 1;
    if (this.difficulty === 'medium') return 2;

    if (this.size <= 3) return 9;
    if (emptyCount <= 10) return 10;
    if (this.size === 4) return 5;
    return 4;
  }

  _minimax(board, depth, maxDepth, alpha, beta, isMaximizing, emptyCount, hash) {
    this.lastSearchStats.nodesVisited++;
    if (depth > this.lastSearchStats.depthReached) {
      this.lastSearchStats.depthReached = depth;
    }

    const alphaOrig = alpha;
    const betaOrig = beta;
    const remainingDepth = maxDepth - depth;

    const ttKey = `${hash}_${isMaximizing ? 1 : 0}`;
    const cached = this.transpositionTable.get(ttKey);
    if (cached && cached.depth >= remainingDepth) {
      this.lastSearchStats.ttHits++;
      if (cached.flag === TT_EXACT) return cached.value;
      if (cached.flag === TT_LOWERBOUND) alpha = Math.max(alpha, cached.value);
      else if (cached.flag === TT_UPPERBOUND) beta = Math.min(beta, cached.value);
      if (alpha >= beta) {
        this.lastSearchStats.alphaBetaCutoffs++;
        return cached.value;
      }
    }

    const winner = this.checkWinner(board);
    if (winner === this.aiPlayerId) return WIN_SCORE - depth;
    if (winner === this.humanPlayerId) return -WIN_SCORE + depth;
    if (emptyCount === 0) return 0;

    if (depth >= maxDepth) {
      return this.evaluateHeuristic(board);
    }

    const emptyIndices = [];
    for (let i = 0; i < board.length; i++) {
      if (board[i] === 0) emptyIndices.push(i);
    }
    const orderedMoves = this._orderMoves(board, emptyIndices, isMaximizing);

    let bestValue;

    if (isMaximizing) {
      bestValue = -Infinity;
      for (let i = 0; i < orderedMoves.length; i++) {
        const idx = orderedMoves[i];
        board[idx] = this.aiPlayerId;
        const nextHash = hash ^ this.zobristTable[idx][0];

        const evalScore = this._minimax(
          board,
          depth + 1,
          maxDepth,
          alpha,
          beta,
          false,
          emptyCount - 1,
          nextHash
        );

        board[idx] = 0;
        if (evalScore > bestValue) bestValue = evalScore;
        if (bestValue > alpha) alpha = bestValue;
        if (beta <= alpha) {
          this.lastSearchStats.alphaBetaCutoffs++;
          break;
        }
      }
    } else {
      bestValue = Infinity;
      for (let i = 0; i < orderedMoves.length; i++) {
        const idx = orderedMoves[i];
        board[idx] = this.humanPlayerId;
        const nextHash = hash ^ this.zobristTable[idx][1];

        const evalScore = this._minimax(
          board,
          depth + 1,
          maxDepth,
          alpha,
          beta,
          true,
          emptyCount - 1,
          nextHash
        );

        board[idx] = 0;
        if (evalScore < bestValue) bestValue = evalScore;
        if (bestValue < beta) beta = bestValue;
        if (beta <= alpha) {
          this.lastSearchStats.alphaBetaCutoffs++;
          break;
        }
      }
    }

    let flag = TT_EXACT;
    if (bestValue <= alphaOrig) flag = TT_UPPERBOUND;
    else if (bestValue >= betaOrig) flag = TT_LOWERBOUND;

    if (this.transpositionTable.size > 250_000) {
      this.transpositionTable.clear();
    }
    this.transpositionTable.set(ttKey, {
      value: bestValue,
      depth: remainingDepth,
      flag,
    });

    return bestValue;
  }

  getBestMove(boardInput) {
    const startTime = performance.now();
    const board = this._normalizeBoard(boardInput);

    this.lastSearchStats = {
      nodesVisited: 0,
      alphaBetaCutoffs: 0,
      ttHits: 0,
      depthReached: 0,
      evaluatedScore: 0,
      elapsedMs: 0,
      hyperedgeCount: this.hyperedges.length,
      difficulty: this.difficulty,
    };

    const emptyIndices = [];
    for (let i = 0; i < board.length; i++) {
      if (board[i] === 0) emptyIndices.push(i);
    }

    if (emptyIndices.length === 0 || this.checkWinner(board) !== 0) {
      return null;
    }

    if (this.difficulty === 'easy' && Math.random() < 0.5) {
      const randomIdx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
      this.lastSearchStats.elapsedMs = Number((performance.now() - startTime).toFixed(2));
      return {
        col: randomIdx % this.size,
        row: Math.floor(randomIdx / this.size),
        index: randomIdx,
        score: 0,
        stats: { ...this.lastSearchStats },
      };
    }

    const candidates = this._getRootCandidates(board, emptyIndices);
    const maxDepth = this._resolveMaxDepth(emptyIndices.length);
    const rootHash = this._computeBoardHash(board);

    let chosenMove = { idx: candidates[0], score: -Infinity };

    if (
      this.difficulty === 'hard' &&
      candidates.length === 1 &&
      emptyIndices.length === this.size * this.size
    ) {
      chosenMove = {
        idx: candidates[0],
        score: this.evaluateHeuristic(board),
      };
    } else if (this.difficulty === 'medium') {
      const scoredMoves = [];
      for (let i = 0; i < candidates.length; i++) {
        const idx = candidates[i];
        board[idx] = this.aiPlayerId;
        const nextHash = rootHash ^ this.zobristTable[idx][0];

        const score = this._minimax(
          board,
          1,
          maxDepth,
          -Infinity,
          Infinity,
          false,
          emptyIndices.length - 1,
          nextHash
        );

        board[idx] = 0;
        scoredMoves.push({ idx, score });
      }

      scoredMoves.sort((a, b) => b.score - a.score);

      const hasImmediateWin = scoredMoves[0].score >= WIN_SCORE - 2;
      if (!hasImmediateWin && scoredMoves.length > 1 && Math.random() < 0.25) {
        chosenMove = scoredMoves[1];
      } else {
        chosenMove = scoredMoves[0];
      }
    } else {
      let alpha = -Infinity;
      const beta = Infinity;

      for (let i = 0; i < candidates.length; i++) {
        const idx = candidates[i];
        board[idx] = this.aiPlayerId;
        const nextHash = rootHash ^ this.zobristTable[idx][0];

        const score = this._minimax(
          board,
          1,
          maxDepth,
          alpha,
          beta,
          false,
          emptyIndices.length - 1,
          nextHash
        );

        board[idx] = 0;

        if (score > chosenMove.score) {
          chosenMove = { idx, score };
        }
        if (chosenMove.score > alpha) {
          alpha = chosenMove.score;
        }
      }
    }

    this.lastSearchStats.evaluatedScore = chosenMove.score;
    this.lastSearchStats.elapsedMs = Number((performance.now() - startTime).toFixed(2));

    return {
      col: chosenMove.idx % this.size,
      row: Math.floor(chosenMove.idx / this.size),
      index: chosenMove.idx,
      score: chosenMove.score,
      stats: { ...this.lastSearchStats },
    };
  }
}