import { Viewer } from './viewer.js';
import { createAnimation } from './animation.js';

const canvas = document.querySelector('#c');
const fileInput = document.getElementById('file-input');
const promptInput = document.getElementById('prompt-input');
const generateButton = document.getElementById('generate-button');
const modelInfo = document.getElementById('model-info');
const statusText = document.getElementById('status-text');
const loadingIndicator = document.getElementById('loading-indicator');

let viewer;
let currentSkeleton = null;
let currentModelFilename = null;

function init() {
    viewer = new Viewer(canvas);
    setupEventListeners();
    viewer.start();
    updateUI();
}

function setupEventListeners() {
    fileInput.addEventListener('change', handleFileLoad);
    generateButton.addEventListener('click', handleGenerateAnimation);
    promptInput.addEventListener('input', updateUI);
}

async function handleFileLoad(event) {
    const file = event.target.files[0];
    if (!file) return;

    currentModelFilename = file.name;
    statusText.textContent = 'Loading model...';
    generateButton.disabled = true;

    try {
        const url = URL.createObjectURL(file);
        const { skeleton, boneCount } = await viewer.loadModel(url);
        URL.revokeObjectURL(url);
        
        currentSkeleton = skeleton;
        modelInfo.textContent = `Loaded '${file.name}'. Found ${boneCount} bones.`;
        statusText.textContent = 'Model loaded. Ready to generate animations.';
    } catch (error) {
        console.error('Error loading model:', error);
        modelInfo.textContent = 'Failed to load model.';
        statusText.textContent = `Error: ${error.message}`;
        currentSkeleton = null;
        currentModelFilename = null;
    }
    updateUI();
}

async function handleGenerateAnimation() {
    if (!currentSkeleton || !promptInput.value.trim()) {
        statusText.textContent = 'Please load a model and enter a prompt first.';
        return;
    }

    setLoading(true);
    statusText.textContent = 'Sending request to AI...';

    try {
        const prompt = promptInput.value.trim();
        const animationClip = await createAnimation(currentSkeleton, prompt, currentModelFilename);
        
        statusText.textContent = 'Animation received, playing now.';
        viewer.playAnimation(animationClip);

    } catch (error) {
        console.error('Animation generation failed:', error);
        statusText.textContent = `Error: ${error.message}`;
    } finally {
        setLoading(false);
    }
}

function setLoading(isLoading) {
    if (isLoading) {
        loadingIndicator.classList.remove('hidden');
        generateButton.classList.add('hidden');
        generateButton.disabled = true;
        promptInput.disabled = true;
        fileInput.disabled = true;
    } else {
        loadingIndicator.classList.add('hidden');
        generateButton.classList.remove('hidden');
        promptInput.disabled = false;
        fileInput.disabled = false;
        updateUI();
    }
}

function updateUI() {
    const hasModel = currentSkeleton !== null;
    const hasPrompt = promptInput.value.trim().length > 0;
    generateButton.disabled = !hasModel || !hasPrompt;
}

init();