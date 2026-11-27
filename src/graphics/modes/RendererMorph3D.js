import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { THEME } from '../utils/Theme.js';
import { TopologyRules } from '../../core/TopologyRules.js';

const SQRT5 = Math.sqrt(5);
const TWO_PI = 2 * Math.PI;
const HALF_PI = Math.PI / 2;

const GEODESIC_COLORS = {
    horizontal: '#38bdf8',
    vertical: '#f43f5e',
    diagMain: '#f59e0b',
    diagAnti: '#a855f7',
};

export function evaluateTopologyGeometry(posAttr, baseUVs, topology, L0, t1, t2) {
    const count = posAttr.count;

    const rMinor = topology === 'cylinder' ? 2.5 : 1.2;
    const rMajor = 3.0;
    const currLu = THREE.MathUtils.lerp(L0, TWO_PI * rMinor, t1);
    const currLv = THREE.MathUtils.lerp(L0, TWO_PI * rMajor, t2);
    const invTwoPiT1 = t1 >= 1e-4 ? 1 / (TWO_PI * t1) : 0;
    const invTwoPiT2 = t2 >= 1e-4 ? 1 / (TWO_PI * t2) : 0;
    const zShiftU = rMinor * Math.sin(HALF_PI * t1);
    const zShiftV = rMajor * Math.sin(HALF_PI * t2);

    const rMobius = 2.4;
    const wMobius = THREE.MathUtils.lerp(L0, 2.5, t2);
    const rhoMobius = t2 >= 1e-4 ? THREE.MathUtils.lerp(L0, TWO_PI * rMobius, t2) / (TWO_PI * t2) : 0;
    const mobiusShiftX = rMobius * Math.sin(HALF_PI * t2);

    for (let i = 0; i < count; i++) {
        const u = baseUVs[i * 2];
        const v = baseUVs[i * 2 + 1];
        const uCentered = u - 0.5;
        const vCentered = v - 0.5;

        if (topology === 'plane') {
            posAttr.setXYZ(i, uCentered * L0, vCentered * L0, 0);
            continue;
        }

        if (topology === 'mobius') {
            const w = uCentered * wMobius;
            if (t2 < 1e-4) {
                posAttr.setXYZ(i, w, vCentered * L0, 0);
            } else {
                const phi = TWO_PI * vCentered * t2;
                const alpha = Math.PI * vCentered * t2;
                const cosAlpha = Math.cos(alpha);
                const sinPhi = Math.sin(phi);
                const cosPhi = Math.cos(phi);

                const x = w * cosAlpha * cosPhi + rhoMobius * (cosPhi - 1) + mobiusShiftX;
                const y = (rhoMobius + w * cosAlpha) * sinPhi;
                const z = w * Math.sin(alpha);
                posAttr.setXYZ(i, x, y, z);
            }
            continue;
        }

        if (topology === 'rp2') {
            const xFlat = uCentered * L0;
            const yFlat = vCentered * L0;

            if (t2 < 1e-4) {
                posAttr.setXYZ(i, xFlat, yFlat, 0);
                continue;
            }

            const s = 2 * u - 1;
            const t = 2 * v - 1;
            const m = Math.max(Math.abs(s), Math.abs(t));

            let sx = 0;
            let sy = 0;
            let sz = 1;
            if (m > 1e-7) {
                const psi = Math.atan2(t, s);
                const colat = HALF_PI * m;
                const sinColat = Math.sin(colat);
                sx = sinColat * Math.cos(psi);
                sy = sinColat * Math.sin(psi);
                sz = Math.cos(colat);
            }

            const invDenom = 1 / (1 + sz);
            const a = sx * invDenom;
            const b = sy * invDenom;

            const a2 = a * a;
            const b2 = b * b;
            const ab = a * b;
            const z2r = a2 - b2;
            const z2i = 2 * ab;
            const z3r = z2r * a - z2i * b;
            const z3i = z2r * b + z2i * a;
            const z4r = z2r * z2r - z2i * z2i;
            const z4i = 2 * z2r * z2i;
            const z6r = z3r * z3r - z3i * z3i;
            const z6i = 2 * z3r * z3i;

            const pr = z6r + SQRT5 * z3r - 1;
            const pi = z6i + SQRT5 * z3i;
            const pMagSq = pr * pr + pi * pi;

            const oneMinusZ4r = 1 - z4r;
            const oneMinusZ4i = -z4i;
            const w1r = a * oneMinusZ4r - b * oneMinusZ4i;
            const w1i = a * oneMinusZ4i + b * oneMinusZ4r;
            const u1 = -1.5 * (w1i * pr - w1r * pi);

            const onePlusZ4r = 1 + z4r;
            const w2r = a * onePlusZ4r - b * z4i;
            const w2i = a * z4i + b * onePlusZ4r;
            const u2 = -1.5 * (w2r * pr + w2i * pi);

            const w3r = 1 + z6r;
            const w3i = z6i;
            const u3 = (w3i * pr - w3r * pi) - 0.5 * pMagSq;

            const normSq = u1 * u1 + u2 * u2 + u3 * u3;
            const scale = normSq > 1e-12 ? (1.65 * pMagSq) / normSq : 0;

            const bx = u1 * scale;
            const by = u3 * scale + 0.85;
            const bz = u2 * scale;

            posAttr.setXYZ(
                i,
                THREE.MathUtils.lerp(xFlat, bx, t2),
                THREE.MathUtils.lerp(yFlat, by, t2),
                THREE.MathUtils.lerp(0, bz, t2)
            );
            continue;
        }

        const theta = uCentered * TWO_PI * t1;
        const xCyl = t1 < 1e-4 ? uCentered * L0 : currLu * Math.sin(theta) * invTwoPiT1;
        const zRaw = t1 < 1e-4 ? 0 : currLu * (1 - Math.cos(theta)) * invTwoPiT1;
        const zCentered = zRaw - zShiftU;

        if (topology === 'cylinder') {
            posAttr.setXYZ(i, xCyl, vCentered * L0, zCentered);
        } else if (topology === 'torus') {
            const phi = vCentered * TWO_PI * t2;
            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const yBend = t2 < 1e-4 ? vCentered * L0 : currLv * sinPhi * invTwoPiT2;
            const zBend = t2 < 1e-4 ? 0 : currLv * (1 - cosPhi) * invTwoPiT2;

            posAttr.setXYZ(
                i,
                xCyl,
                yBend - zCentered * sinPhi,
                zBend + zCentered * cosPhi - zShiftV
            );
        } else if (topology === 'klein') {
            const yCyl = vCentered * L0;
            const ku = v * TWO_PI;
            const kv = u * TWO_PI;
            const halfKu = ku * 0.5;
            const cosKu = Math.cos(ku);
            const sinKu = Math.sin(ku);
            const sinHalfKu = Math.sin(halfKu);
            const cosKv = Math.cos(kv);
            const sinKv = Math.sin(kv);
            const tubeProfile = 2 * (1 - cosKu * 0.5);

            let kx;
            let kz;
            if (ku < Math.PI) {
                kx = 3 * cosKu * (1 + sinKu) + tubeProfile * cosKu * cosKv;
                kz = -8 * sinKu - tubeProfile * sinKu * cosKv;
            } else {
                kx = 3 * cosKu * (1 + sinKu) + tubeProfile * Math.cos(kv + Math.PI);
                kz = -8 * sinKu;
            }
            const ky = -tubeProfile * sinHalfKu * sinKv;

            posAttr.setXYZ(
                i,
                THREE.MathUtils.lerp(xCyl, kx * 0.4, t2),
                THREE.MathUtils.lerp(yCyl, ky * 0.4, t2),
                THREE.MathUtils.lerp(zCentered, kz * 0.4, t2)
            );
        }
    }

    posAttr.needsUpdate = true;
}

export function renderBoardToTexture(ctx, board, hoveredCell, topology = 'torus', xrayEnabled = false) {
    const size = THEME.textureSize;
    const n = board.size;
    const cellSize = size / n;

    // Fundo do tabuleiro
    ctx.fillStyle = THEME.boardBg;
    ctx.fillRect(0, 0, size, size);

    // Destaque de hover
    if (hoveredCell && (xrayEnabled || board.grid[hoveredCell.row][hoveredCell.col] === 0)) {
        ctx.fillStyle = THEME.hoverColor;
        ctx.fillRect(
            hoveredCell.col * cellSize,
            hoveredCell.row * cellSize,
            cellSize,
            cellSize
        );
    }

    // Modo Raio-X: geodésicas ativas e ∈ E_S na textura 3D (compartilhada com Renderer3D)
    if (xrayEnabled) {
        const incidentGeodesics = TopologyRules.getXRayGeodesics(
            board,
            hoveredCell,
            topology
        );
        const halfCell = cellSize / 2;

        ctx.save();
        ctx.lineCap = 'round';

        for (const geo of incidentGeodesics) {
            ctx.globalAlpha = geo.isThreat ? 0.92 : 0.45;
            ctx.lineWidth = geo.isThreat
                ? Math.max(8, cellSize * 0.12)
                : Math.max(6, cellSize * 0.085);
            ctx.strokeStyle = GEODESIC_COLORS[geo.kind] || '#38bdf8';
            for (const step of geo.steps) {
                const cx = step.col * cellSize + halfCell;
                const cy = step.row * cellSize + halfCell;
                ctx.beginPath();
                ctx.moveTo(cx - step.inDx * halfCell, cy - step.inDy * halfCell);
                ctx.lineTo(cx + step.outDx * halfCell, cy + step.outDy * halfCell);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    // Linhas da grade
    ctx.strokeStyle = THEME.gridColor;
    ctx.lineWidth = THEME.gridWidth3D;
    ctx.beginPath();
    for (let i = 1; i < n; i++) {
        ctx.moveTo(i * cellSize, 0);
        ctx.lineTo(i * cellSize, size);
        ctx.moveTo(0, i * cellSize);
        ctx.lineTo(size, i * cellSize);
    }
    ctx.stroke();

    // Borda externa (costura topológica)
    ctx.strokeStyle = THEME.centerBorderColor;
    ctx.lineWidth = THEME.centerBorderWidth3D;
    ctx.strokeRect(0, 0, size, size);

    // Peças
    ctx.font = `${Math.floor(cellSize * 0.6)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let row = 0; row < n; row++) {
        for (let col = 0; col < n; col++) {
            const val = board.grid[row][col];
            if (val !== 0) {
                const pConfig = val === 1 ? THEME.player1 : THEME.player2;
                ctx.fillStyle = pConfig.color;
                ctx.fillText(
                    pConfig.symbol,
                    col * cellSize + cellSize / 2,
                    row * cellSize + cellSize / 2
                );
            }
        }
    }

    // Linha de Vitória
    if (board.winningPath) {
        ctx.strokeStyle = THEME.winLineColor;
        ctx.lineWidth = THEME.winLineWidth3D;
        ctx.lineCap = 'round';

        const halfCell = cellSize / 2;
        board.winningPath.forEach((step) => {
            const cx = step.col * cellSize + halfCell;
            const cy = step.row * cellSize + halfCell;

            ctx.beginPath();
            ctx.moveTo(cx - step.inDx * halfCell, cy - step.inDy * halfCell);
            ctx.lineTo(cx + step.outDx * halfCell, cy + step.outDy * halfCell);
            ctx.stroke();
        });
    }
}

export class RendererMorph3D {
    constructor(board, containerId, topology = 'torus', options = {}) {
        this.board = board;
        this.topology = topology;
        this.container = document.getElementById(containerId);
        this.isOverlay = Boolean(options.isOverlay);
        this.hoveredCell = null;
        this.xrayEnabled = false;

        this.morphState = {
            rollU: 0,
            bendV: 0
        };
        this.isFolded = false;

        this.createTextureCanvas();

        const fallbackSize = Math.min(600, window.innerWidth - 24, window.innerHeight - 140);
        const canvasSize = options.canvasSize || Math.max(300, Math.floor(fallbackSize / 3) * 3);

        this.L0 = 6.0;
        const fov = 45;
        this.zExact = (3 * this.L0) / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
        this.camera.position.set(0, 0, this.zExact);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(canvasSize, canvasSize);
        this.renderer.domElement.style.display = 'block';
        if (this.isOverlay) {
            this.renderer.domElement.classList.add('canvas-overlay-3d');
        }
        this.container.appendChild(this.renderer.domElement);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;

        this.geometry = new THREE.PlaneGeometry(1, 1, 64, 64);
        this.baseUVs = this.geometry.attributes.uv.array.slice();

        const isSelfIntersecting = this.topology === 'klein' || this.topology === 'rp2';
        const material = new THREE.MeshStandardMaterial({
            map: this.canvasTexture,
            emissiveMap: this.canvasTexture,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: 0,
            side: THREE.DoubleSide,
            roughness: THEME.materialRoughness,
            metalness: THEME.materialMetalness,
            transparent: isSelfIntersecting,
            opacity: 1.0,
            depthWrite: true
        });

        this.mesh = new THREE.Mesh(this.geometry, material);
        this.scene.add(this.mesh);

        this.ambientLight = new THREE.AmbientLight(0xffffff, Math.PI);
        this.scene.add(this.ambientLight);

        this.dirLight = new THREE.DirectionalLight(0xffffff, 0);
        this.dirLight.position.set(5, 10, 10);
        this.scene.add(this.dirLight);

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.updateGeometry();
        this.draw();

        this.animationId = null;
        this.animate();

        const delay = this.isOverlay ? 150 : 600;
        this.initialFoldTimeout = setTimeout(() => this.fold(), delay);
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

    updateGeometry() {
        evaluateTopologyGeometry(
            this.geometry.attributes.position,
            this.baseUVs,
            this.topology,
            this.L0,
            this.morphState.rollU,
            this.morphState.bendV
        );
        this.geometry.computeVertexNormals();
    }

    fold() {
        clearTimeout(this.initialFoldTimeout);
        if (this.timeline) this.timeline.kill();
        this.isFolded = true;

        const isSelfIntersecting = this.topology === 'klein' || this.topology === 'rp2';
        if (isSelfIntersecting) {
            this.mesh.material.depthWrite = false;
            gsap.to(this.mesh.material, {
                opacity: 0.42,
                emissiveIntensity: 0.35,
                duration: 1.5,
                ease: 'power2.inOut'
            });
        }

        this.timeline = gsap.timeline({
            onUpdate: () => this.updateGeometry()
        });

        if (this.topology === 'mobius' || this.topology === 'rp2') {
            this.timeline.to(this.morphState, {
                bendV: 1,
                duration: 1.8,
                ease: 'power2.inOut'
            });
        } else if (this.topology !== 'plane') {
            this.timeline.to(this.morphState, {
                rollU: 1,
                duration: 1.4,
                ease: 'power2.inOut'
            });

            if (this.topology !== 'cylinder') {
                this.timeline.to(this.morphState, {
                    bendV: 1,
                    duration: 1.6,
                    ease: 'power2.inOut'
                }, '-=0.3');
            }
        }

        gsap.to(this.camera.position, {
            x: 0,
            y: 8,
            z: 14,
            duration: 2.2,
            ease: 'power2.inOut'
        });

        gsap.to(this.ambientLight, { intensity: 1.6, duration: 1.5 });
        gsap.to(this.dirLight, { intensity: 2.0, duration: 1.5 });
    }

    unfold() {
        clearTimeout(this.initialFoldTimeout);
        if (this.timeline) this.timeline.kill();
        this.isFolded = false;

        if (this.topology === 'klein' || this.topology === 'rp2') {
            gsap.to(this.mesh.material, {
                opacity: 1.0,
                emissiveIntensity: 0,
                duration: 1.2,
                ease: 'power2.inOut',
                onComplete: () => {
                    if (!this.isFolded && this.mesh) {
                        this.mesh.material.depthWrite = true;
                    }
                }
            });
        }

        this.timeline = gsap.timeline({
            onUpdate: () => this.updateGeometry()
        });

        this.timeline.to(this.morphState, {
            bendV: 0,
            duration: 1.2,
            ease: 'power2.inOut'
        }).to(this.morphState, {
            rollU: 0,
            duration: 1.2,
            ease: 'power2.inOut'
        }, '-=0.2');

        gsap.to(this.camera.position, {
            x: 0,
            y: 0,
            z: this.zExact,
            duration: 2.0,
            ease: 'power2.inOut'
        });

        gsap.to(this.ambientLight, { intensity: Math.PI, duration: 1.5 });
        gsap.to(this.dirLight, { intensity: 0, duration: 1.5 });
    }

    toggleFold() {
        if (this.isFolded) this.unfold();
        else this.fold();
    }

    createTextureCanvas() {
        this.textureCanvas = document.createElement('canvas');
        this.textureCanvas.width = THEME.textureSize;
        this.textureCanvas.height = THEME.textureSize;
        this.textureCtx = this.textureCanvas.getContext('2d');

        this.canvasTexture = new THREE.CanvasTexture(this.textureCanvas);
        this.canvasTexture.colorSpace = THREE.SRGBColorSpace;
    }

    draw() {
        if (this.mesh) {
            this.mesh.material.roughness = THEME.materialRoughness;
            this.mesh.material.metalness = THEME.materialMetalness;
        }

        renderBoardToTexture(
            this.textureCtx,
            this.board,
            this.hoveredCell,
            this.topology,
            this.xrayEnabled
        );
        this.canvasTexture.needsUpdate = true;
    }

    getGridIntersection(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObject(this.mesh);

        if (intersects.length > 0) {
            const uv = intersects[0].uv;
            const col = THREE.MathUtils.clamp(Math.floor(uv.x * this.board.size), 0, this.board.size - 1);
            const row = THREE.MathUtils.clamp(Math.floor((1.0 - uv.y) * this.board.size), 0, this.board.size - 1);
            return { col, row };
        }
        return null;
    }

    animate() {
        this.animationId = requestAnimationFrame(this.animate.bind(this));
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }

    destroy() {
        clearTimeout(this.initialFoldTimeout);
        if (this.timeline) this.timeline.kill();
        cancelAnimationFrame(this.animationId);
        this.controls.dispose();
        if (this.renderer.domElement.parentNode) {
            this.container.removeChild(this.renderer.domElement);
        }
        this.geometry.dispose();
        this.mesh.material.dispose();
        this.canvasTexture.dispose();
        this.renderer.dispose();
    }
}