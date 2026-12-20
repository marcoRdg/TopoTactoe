/**
 * @fileoverview Controlador da HUD (popover de superfícies, status, Raio-X,
 * telemetria da IA, homologia opcional, dock segmentada e animações GSAP).
 */

import gsap from 'gsap';
import { AIPlayer } from '../core/AIPlayer.js';
import { TopologyRules, XRAY_CONFIG } from '../core/TopologyRules.js';
import { HOMOLOGY_GROUP_META } from '../core/Homology.js';
import { THEME } from '../graphics/utils/Theme.js';
import { TOPOLOGY_META, renderTopologyCards } from './topologyIcons.js';

const GLIDER_GROUP_IDS = [
  'theme-group',
  'view-group',
  'size-group',
  'opponent-group',
  'difficulty-group',
  'ai-side-group',
];

export class HudController {
  constructor(initialTopology = 'torus') {
    this.isPopoverOpen = false;
    this.isXrayEnabled = false;

    this.statusPill = document.getElementById('status-pill');
    this.statusDot = document.getElementById('status-dot');
    this.statusBar = document.getElementById('status-bar');
    this.foldBtn = document.getElementById('fold-btn');
    this.restartBtn = document.getElementById('restart-btn');

    this.xrayBtn = document.getElementById('xray-btn');
    this.xrayPanel = document.getElementById('xray-panel');
    this.xrayGeodesicEl = document.getElementById('xray-geodesic-info');
    this.telemetryEl = document.getElementById('ai-telemetry');
    this.homologyEl = document.getElementById('homology-telemetry');

    this.topoTrigger = document.getElementById('topology-trigger');
    this.topoPopover = document.getElementById('topology-popover');
    this.aiDrawer = document.getElementById('ai-drawer');

    renderTopologyCards(this.topoPopover, initialTopology);
  }

  applyPageTheme() {
    document.body.style.backgroundColor = THEME.pageBg;
    document.body.style.color = THEME.textColor;
  }

  getPlayerInfo(player) {
    if (player === 1) {
      const name = THEME.player1?.name || 'Vermelho';
      const color = THEME.player1?.color || THEME.player1?.hex || '#ff7777';
      return { label: `X (${name})`, color };
    }
    const name = THEME.player2?.name || 'Azul';
    const color = THEME.player2?.color || THEME.player2?.hex || '#7799ff';
    return { label: `O (${name})`, color };
  }

  updateStatus(text, accentColor = '#cccccc') {
    if (!this.statusBar || !this.statusDot) return;
    this.statusBar.innerText = text;
    this.statusDot.style.backgroundColor = accentColor;
    this.statusDot.style.color = accentColor;
  }

  setThinkingState(isThinking) {
    if (!this.statusPill) return;
    this.statusPill.classList.toggle('is-thinking', Boolean(isThinking));
  }

  setFoldButtonVisible(visible) {
    if (!this.foldBtn) return;
    this.foldBtn.style.display = visible ? 'inline-flex' : 'none';
  }

  canToggleFold() {
    return Boolean(this.foldBtn && this.foldBtn.style.display !== 'none');
  }

  // Atualiza o chip opcional `#homology-telemetry` quando presente no DOM
  updateHomologyDisplay(topology, winHomology = null) {
    if (!this.homologyEl) return;
    if (winHomology) {
      this.homologyEl.innerText = `Ciclo Vencedor · ${winHomology}`;
    } else {
      this.homologyEl.innerText = `${HOMOLOGY_GROUP_META[topology]} · Aguardando ciclo`;
    }
  }

  updateAiTelemetry(stats) {
    if (!this.telemetryEl || !stats) return;
    this.telemetryEl.innerText =
      `IA (${stats.difficulty}) · Linhas: ${stats.hyperedgeCount} · ` +
      `Nós: ${stats.nodesVisited} · Podas α-β: ${stats.alphaBetaCutoffs} · ${stats.elapsedMs}ms`;
  }

  /**
   * Atualiza o readout de geodésicas no painel Raio-X com base na célula sob o cursor
   * e na configuração ativa (`XRAY_CONFIG`).
   */
  updateXrayHoverReadout(board, cell, topology) {
    if (!this.xrayGeodesicEl || !board) return;

    const activeGeodesics = TopologyRules.getXRayGeodesics(board, cell, topology);

    if (!cell) {
      if (XRAY_CONFIG.includePlacedPieces && activeGeodesics.length > 0) {
        const label = XRAY_CONFIG.onlyWinnable
          ? 'trajetórias vencíveis ativas'
          : 'geodésicas ativas';
        this.xrayGeodesicEl.innerText = `Raio-X · ${activeGeodesics.length} ${label}`;
      } else {
        this.xrayGeodesicEl.innerText = 'Raio-X · Passe o cursor sobre uma célula';
      }
      return;
    }

    const totalIncident = TopologyRules.getIncidentGeodesics(
      cell.col,
      cell.row,
      board.size,
      topology
    ).length;

    if (XRAY_CONFIG.onlyWinnable) {
      this.xrayGeodesicEl.innerText =
        `Célula (${cell.col}, ${cell.row}) · ${activeGeodesics.length}/${totalIncident} trajetórias vencíveis`;
    } else {
      this.xrayGeodesicEl.innerText =
        `Célula (${cell.col}, ${cell.row}) · deg(v) = ${totalIncident} geodésicas incidentes`;
    }
  }

  /**
   * Alterna a visibilidade do painel analítico Raio-X com fade/slide via GSAP
   * e notifica o caller para sincronizar os renderizadores.
   */
  toggleXrayPanel(forceState = null, onToggle = null) {
    this.isXrayEnabled = forceState !== null ? forceState : !this.isXrayEnabled;

    if (this.xrayBtn) {
      this.xrayBtn.classList.toggle('is-toggled', this.isXrayEnabled);
      this.xrayBtn.setAttribute('aria-pressed', String(this.isXrayEnabled));
    }

    if (typeof onToggle === 'function') {
      onToggle(this.isXrayEnabled);
    }

    if (!this.xrayPanel) return;

    gsap.killTweensOf(this.xrayPanel);
    if (this.isXrayEnabled) {
      gsap.set(this.xrayPanel, { display: 'flex' });
      gsap.fromTo(
        this.xrayPanel,
        { opacity: 0, y: -6 },
        { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }
      );
    } else {
      gsap.to(this.xrayPanel, {
        opacity: 0,
        y: -6,
        duration: 0.2,
        ease: 'power2.in',
        onComplete: () => {
          if (!this.isXrayEnabled) gsap.set(this.xrayPanel, { display: 'none' });
        },
      });
    }
  }

  /**
   * Sincroniza ícone, nome e metadado opcional (`#active-topo-meta`) no botão gatilho
   * com o card SVG ativo no popover.
   */
  updateTopologyTriggerUI(size, topology) {
    const activeCard = document.querySelector(`.topo-card[data-topology="${topology}"]`);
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

    const edgeCount = AIPlayer.buildHyperedges(size, topology).length;
    const meta = TOPOLOGY_META[topology];
    if (nameSlot && meta) nameSlot.innerText = meta.name;
    if (metaSlot && meta) {
      metaSlot.innerText = meta.info ? `${meta.info} · ${edgeCount} linhas` : `${edgeCount} linhas`;
    }
  }

  /**
   * Abre ou fecha o popover 3×2 de superfícies com animação GSAP de escala/opacidade.
   */
  toggleTopologyPopover(forceState = null) {
    this.isPopoverOpen = forceState !== null ? forceState : !this.isPopoverOpen;
    this.topoTrigger.setAttribute('aria-expanded', String(this.isPopoverOpen));

    if (this.isPopoverOpen) {
      this.topoPopover.classList.add('is-open');
      gsap.set(this.topoPopover, { visibility: 'visible' });
      gsap.to(this.topoPopover, {
        opacity: 1,
        scale: 1,
        y: 0,
        duration: 0.28,
        ease: 'back.out(1.4)',
      });
    } else {
      this.topoPopover.classList.remove('is-open');
      gsap.to(this.topoPopover, {
        opacity: 0,
        scale: 0.92,
        y: -8,
        duration: 0.2,
        ease: 'power2.in',
        onComplete: () => {
          if (!this.isPopoverOpen) gsap.set(this.topoPopover, { visibility: 'hidden' });
        },
      });
    }
  }

  moveGlider(groupEl, targetBtn, animate = true) {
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

  // Conecta um grupo de botões segmentados mantendo o indicador deslizante (glider) sincronizado
  bindSegmentedGroup(groupId, onSelect) {
    const groupEl = document.getElementById(groupId);
    if (!groupEl) return;

    const buttons = Array.from(groupEl.querySelectorAll('.seg-btn'));
    const initialActive = groupEl.querySelector('.seg-btn.is-active') || buttons[0];
    this.moveGlider(groupEl, initialActive, false);

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('is-active')) return;
        buttons.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        this.moveGlider(groupEl, btn, true);
        onSelect(btn.dataset);
      });
    });
  }

  animateAiDrawer(isPve) {
    if (!this.aiDrawer) return;
    if (isPve) {
      gsap.set(this.aiDrawer, { display: 'inline-flex' });
      gsap.to(this.aiDrawer, {
        width: 'auto',
        opacity: 1,
        duration: 0.35,
        ease: 'power3.out',
        onComplete: () => {
          ['difficulty-group', 'ai-side-group'].forEach((id) => {
            const grp = document.getElementById(id);
            const active = grp?.querySelector('.seg-btn.is-active');
            if (grp && active) this.moveGlider(grp, active, false);
          });
        },
      });
    } else {
      gsap.to(this.aiDrawer, {
        width: 0,
        opacity: 0,
        duration: 0.25,
        ease: 'power2.inOut',
        onComplete: () => {
          gsap.set(this.aiDrawer, { display: 'none' });
        },
      });
    }
  }

  syncGliders() {
    GLIDER_GROUP_IDS.forEach((id) => {
      const grp = document.getElementById(id);
      const active = grp?.querySelector('.seg-btn.is-active');
      if (grp && active) this.moveGlider(grp, active, false);
    });
  }

  selectTopologyCard(topology) {
    const card = document.querySelector(`.topo-card[data-topology="${topology}"]`);
    if (card) card.click();
  }

  /**
   * Conecta todos os controles da HUD aos callbacks fornecidos pelo `main.js`.
   */
  bindControls({
    onSelectTopology,
    onChangeMode,
    onChangeSize,
    onChangeOpponent,
    onChangeDifficulty,
    onChangeAiSide,
    onChangeTheme,
    onToggleXray,
    onToggleFold,
    onRestart,
  }) {
    this.topoTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleTopologyPopover();
    });

    document.querySelectorAll('.topo-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const selectedTopo = card.dataset.topology;
        document.querySelectorAll('.topo-card').forEach((c) => c.classList.remove('is-active'));
        card.classList.add('is-active');

        this.toggleTopologyPopover(false);
        onSelectTopology(selectedTopo);
      });
    });

    this.bindSegmentedGroup('view-group', ({ mode }) => onChangeMode(mode));
    this.bindSegmentedGroup('size-group', ({ size }) => onChangeSize(parseInt(size, 10)));
    this.bindSegmentedGroup('opponent-group', ({ opponent }) => onChangeOpponent(opponent));
    this.bindSegmentedGroup('difficulty-group', ({ difficulty }) => onChangeDifficulty(difficulty));
    this.bindSegmentedGroup('ai-side-group', ({ aiside }) => onChangeAiSide(parseInt(aiside, 10)));
    this.bindSegmentedGroup('theme-group', ({ theme }) => onChangeTheme(theme));

    if (this.xrayBtn) {
      this.xrayBtn.addEventListener('click', () => onToggleXray());
    }
    this.foldBtn.addEventListener('click', () => onToggleFold());
    this.restartBtn.addEventListener('click', () => onRestart());

    window.addEventListener('resize', () => this.syncGliders());
  }
}
