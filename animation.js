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
    const boneList = skeleton.map(bone => bone.name).join(', ');
    
    return {
        role: "system",
        content: `You are an expert 3D animator. Generate keyframe data for a 3D model based on a prompt.
Respond ONLY with JSON matching the specified schema.

Model type hint (from filename): "${filename}"
User animation prompt: "${prompt}"

Available bones: ${boneList}

Animate the major bones to create the animation. The animation should be 1-3 seconds long.

JSON Schema:
{
  "duration": number, // in seconds
  "tracks": [
    {
      "boneName": string, // Must be one of the available bones.
      "type": "quaternion", // Use "quaternion" for rotation.
      "keyframes": [
        { "time": number, "value": [number, number, number, number] } // time in secs, value is [x, y, z, w]
      ]
    }
  ]
}

- For rotations, use quaternions. A neutral rotation is [0, 0, 0, 1].
- The first keyframe for each track should be at time 0.
- Create a smooth animation for "${prompt}".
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