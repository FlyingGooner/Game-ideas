// models/index.js – användarens egna 3D-modeller (0.3.34). Varje modell är en GLB som base64 i en egen fil i models/,
// gjord med: node tools/glb2js.mjs fil.glb namn. Namnet väljer artens inställningar i models/presets.js
// (clownfish, blue_tang, yellow_tang, school, acropora, anemone). yaw: vridning i radianer om modellen inte tittar mot +Z.
// Exempel: importera GLB från ./clownfish.js som clownfish och skriv i MODELS:  clownfish: { src: clownfish },
// Tom tills användaren lämnat modeller: då ritas fiskarna och korallerna i kod.
export const MODELS = {};
