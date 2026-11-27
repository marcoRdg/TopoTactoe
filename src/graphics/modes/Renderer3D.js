import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { THEME } from '../utils/Theme.js';
import { evaluateTopologyGeometry, renderBoardToTexture } from './RendererMorph3D.js';

export class Renderer3D {
    constructor(board, containerId, topology = 'torus', options = {}) {
        this.board = board;
        this.topology = topology;
        this.container = document.getElementById(containerId);
        this.hoveredCell = null;
        this.xrayEnabled = false;
        this.createTextureCanvas();

        const fallbackSize = Math.min(600, window.innerWidth - 24, window.innerHeight - 140);
        const canvasSize = options.canvasSize || Math.max(300, Math.floor(fallbackSize / 3) * 3);

        this.L0 = 6.0;
        const fov = 45;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
        this.camera.position.set(0, 8, 14);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(canvasSize, canvasSize);
        this.renderer.domElement.style.display = 'block';
        this.renderer.domElement.classList.add('canvas-3d');
        this.container.appendChild(this.renderer.domElement);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;

        this.geometry = new THREE.PlaneGeometry(1, 1, 64, 64);
        const baseUVs = this.geometry.attributes.uv.array;

        const t1 = this.topology === 'plane' ? 0 : 1;
        const t2 = this.topology === 'plane' ? 0 : 1;
        evaluateTopologyGeometry(
            this.geometry.attributes.position,
            baseUVs,
            this.topology,
            this.L0,
            t1,
            t2
        );
        this.geometry.computeVertexNormals();

        const isSelfIntersecting = this.topology === 'klein' || this.topology === 'rp2';
        const material = new THREE.MeshStandardMaterial({
            map: this.canvasTexture,
            emissiveMap: this.canvasTexture,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: isSelfIntersecting ? 0.35 : 0,
            side: THREE.DoubleSide,
            roughness: THEME.materialRoughness,
            metalness: THEME.materialMetalness,
            transparent: isSelfIntersecting,
            opacity: isSelfIntersecting ? 0.42 : 1.0,
            depthWrite: !isSelfIntersecting
        });

        this.mesh = new THREE.Mesh(this.geometry, material);
        this.scene.add(this.mesh);

        this.ambientLight = new THREE.AmbientLight(0xffffff, 1.6);
        this.scene.add(this.ambientLight);

        this.dirLight = new THREE.DirectionalLight(0xffffff, 2.0);
        this.dirLight.position.set(5, 10, 10);
        this.scene.add(this.dirLight);

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.draw();

        this.animationId = null;
        this.animate();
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