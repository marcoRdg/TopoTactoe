import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { THEME } from '../utils/Theme.js';
import { evaluateTopologyGeometry } from '../utils/ParametricSurfaces.js';
import { renderBoardToTexture } from '../utils/BoardTexture.js';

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

    /**
     * Anima a dobragem da folha plana para a superfície 3D usando GSAP.
     * Superfícies auto-interseccionantes (Klein/ℝP²) ganham transparência para legibilidade.
     */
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

    /**
     * Desfaz a dobragem animando `bendV` e `rollU` de volta a 0 e retornando câmera/luzes ao modo plano.
     */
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

    /**
     * Faz raycasting do ponteiro na malha 3D e converte a coordenada UV atingida em `{ col, row }`.
     */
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