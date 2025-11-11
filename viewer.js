import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class Viewer {
    constructor(canvas) {
        this.canvas = canvas;
        this.scene = new THREE.Scene();
        this.clock = new THREE.Clock();

        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.setSize(window.innerWidth, window.innerHeight);

        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 1.5, 4);
        
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.target.set(0, 1, 0);
        this.controls.update();

        this.mixer = null;
        this.currentModel = null;
        this.skeletonHelper = null;

        this._setupScene();
        this._bindEventListeners();
    }

    _setupScene() {
        this.scene.background = new THREE.Color(0x333333);

        const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 2.5);
        directionalLight.position.set(2, 5, 3);
        this.scene.add(directionalLight);

        const gridHelper = new THREE.GridHelper(10, 10);
        this.scene.add(gridHelper);
    }

    _bindEventListeners() {
        window.addEventListener('resize', this.onWindowResize.bind(this));
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    async loadModel(url) {
        return new Promise((resolve, reject) => {
            const loader = new GLTFLoader();
            loader.load(url, (gltf) => {
                this._clearModel();
                this.currentModel = gltf.scene;

                // Center and scale model
                const box = new THREE.Box3().setFromObject(this.currentModel);
                const size = box.getSize(new THREE.Vector3());
                const center = box.getCenter(new THREE.Vector3());

                this.currentModel.position.x += (this.currentModel.position.x - center.x);
                this.currentModel.position.y += (this.currentModel.position.y - center.y);
                this.currentModel.position.z += (this.currentModel.position.z - center.z);
                
                const maxDim = Math.max(size.x, size.y, size.z);
                const scale = 2.0 / maxDim; // Scale to fit in a 2-unit box
                this.currentModel.scale.set(scale, scale, scale);
                
                this.scene.add(this.currentModel);
                
                this.mixer = new THREE.AnimationMixer(this.currentModel);

                const skeleton = new THREE.SkeletonHelper(this.currentModel);
                skeleton.visible = true; // Make skeleton visible for debugging/interest
                this.scene.add(skeleton);
                this.skeletonHelper = skeleton;

                const bones = this._getBoneStructure();
                if (bones.length === 0) {
                    reject(new Error("Model has no bones. Cannot animate."));
                    return;
                }

                resolve({ skeleton: bones, boneCount: bones.length });

            }, undefined, (error) => {
                console.error('An error happened during model loading', error);
                reject(error);
            });
        });
    }
    
    _getBoneStructure() {
        const bones = [];
        if (!this.currentModel) return bones;

        this.currentModel.traverse((object) => {
            if (object.isBone) {
                bones.push({
                    name: object.name,
                    parent: object.parent.isBone ? object.parent.name : null
                });
            }
        });
        return bones;
    }

    _clearModel() {
        if (this.currentModel) {
            this.scene.remove(this.currentModel);
            this.currentModel = null;
        }
        if (this.skeletonHelper) {
            this.scene.remove(this.skeletonHelper);
            this.skeletonHelper = null;
        }
        if (this.mixer) {
            this.mixer.stopAllAction();
            this.mixer = null;
        }
    }

    playAnimation(clip) {
        if (!this.mixer || !clip) return;
        this.mixer.stopAllAction();
        const action = this.mixer.clipAction(clip);
        action.setLoop(THREE.LoopOnce);
        action.clampWhenFinished = true;
        action.play();
    }
    
    start() {
        this.renderer.setAnimationLoop(this.animate.bind(this));
    }
    
    stop() {
        this.renderer.setAnimationLoop(null);
    }

    animate() {
        const delta = this.clock.getDelta();
        if (this.mixer) {
            this.mixer.update(delta);
        }
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}