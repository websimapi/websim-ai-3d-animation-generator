import * as THREE from 'three';

/**
 * Creates an animation clip by calling an AI model.
 * @param {Array<{name: string, parent: string|null}>} skeleton - The bone structure of the model.
 * @param {string} prompt - The user's text prompt for the animation.
 * @param {string} filename - The filename of the model, used as a hint for the creature type.
 * @returns {Promise<THREE.AnimationClip>} - A promise that resolves to a Three.js AnimationClip.
 */
export async function createAnimation(skeleton, prompt, filename) {
    const aiPrompt = buildAIPrompt(skeleton, prompt, filename);

    const completion = await websim.chat.completions.create({
        messages: [aiPrompt],
        json: true,
    });

    const result = JSON.parse(completion.content);
    console.log("AI Response:", result);

    return parseAIResponseToAnimationClip(result);
}

function buildAIPrompt(skeleton, prompt, filename) {
    const boneList = skeleton.map(bone => `- ${bone.name} (parent: ${bone.parent || 'root'})`).join('\n');
    
    return {
        role: "system",
        content: `You are an expert 3D animator. Your task is to generate keyframe animation data for a given 3D model skeleton based on a user's prompt.
Respond ONLY with JSON that matches the specified schema. Do not include any other text, explanations, or markdown formatting.

The model is from a file named "${filename}". Use this name as a strong hint for what kind of creature you are animating (e.g., "humanoid.glb", "quadruped_wolf.glb", "dragon.glb").

The user wants an animation described as: "${prompt}"

Here is the skeleton structure:
${boneList}

Generate keyframes for the important bones to create this animation. You don't need to animate every single bone. Focus on the major movements.
The animation should last for a reasonable duration for the action, typically between 1 to 3 seconds.

The JSON output should follow this schema:
{
  "duration": number, // Total duration of the animation in seconds.
  "tracks": [
    {
      "boneName": string, // Name of the bone to animate. Must match a name from the skeleton structure.
      "type": "quaternion" | "vector", // "quaternion" for rotation, "vector" for position/scale. Use "quaternion" for almost all bone animations.
      "keyframes": [
        {
          "time": number, // Time in seconds for this keyframe. Starts at 0.
          "value": [number, number, number, number] | [number, number, number] // Array of numbers. 4 for quaternion (x, y, z, w), 3 for vector (x, y, z).
        }
      ]
    }
  ]
}

Quaternion values should be normalized. For a neutral rotation, use [0, 0, 0, 1].
Vector values for position are offsets from the bone's resting position. For a neutral position, use [0, 0, 0].

Create a concise, smooth animation for "${prompt}". Pay attention to timing and easing. The first keyframe for each track should usually be at time 0.
`
    };
}

/**
 * Parses the AI's JSON response into a Three.js AnimationClip.
 * @param {object} aiResponse - The parsed JSON object from the AI.
 * @returns {THREE.AnimationClip}
 */
function parseAIResponseToAnimationClip(aiResponse) {
    const tracks = [];

    if (!aiResponse.tracks || !Array.isArray(aiResponse.tracks)) {
        throw new Error("Invalid AI response: 'tracks' array is missing or not an array.");
    }
    
    for (const trackData of aiResponse.tracks) {
        const times = trackData.keyframes.map(kf => kf.time);
        const values = trackData.keyframes.flatMap(kf => kf.value);

        if (times.length === 0) continue;

        const propertyName = trackData.type === 'quaternion' ? '.quaternion' : '.position';
        const nodeName = `${trackData.boneName}${propertyName}`;
        
        let track;
        if (trackData.type === 'quaternion') {
            track = new THREE.QuaternionKeyframeTrack(nodeName, times, values);
        } else { // 'vector'
            track = new THREE.VectorKeyframeTrack(nodeName, times, values);
        }
        tracks.push(track);
    }
    
    if (tracks.length === 0) {
        throw new Error("AI response contained no valid animation tracks.");
    }

    const duration = aiResponse.duration || -1; // -1 lets Three.js compute duration from tracks
    return new THREE.AnimationClip('ai-generated-animation', duration, tracks);
}