### winter-game-realism

Step-by-step graphics pipeline and prompting guide for building realistic 3D winter and snow games with AI coding assistants (Three.js, WebGL, Godot, Unity, Unreal). Use when the user wants to make a realistic snow/winter game, rally/racing game in snow, improve flat or plastic-looking winter visuals, or asks for graphics prompts instead of vague "make it realistic" instructions.

Instructions

Winter Game Realism

Replace vague prompts like "make it realistic" with a deterministic 4-stage, 12-technique rendering pipeline tailored for winter and snow scenes (such as snow rallies, alpine racing, or winter survival games).

When to Use

- Creating a new 3D winter, snow, ice, or rally game using AI code generation.
- Upgrading a flat, white-paper-like prototype into a grounded, cinematic winter scene.
- Writing targeted graphics prompts for WebGL/Three.js, Godot, Unity, or Unreal Engine.
- Reviewing why a generated snow scene feels lifeless, flat, or slow despite high speed.

Core Rule

Never ask an AI model to "make the graphics realistic". Instead, apply specific rendering terms in order, validating each visual layer before moving to the next.

4-Stage Implementation Pipeline

Stage 1: Surface Geometry and Materials (Break the "White Paper" Look)

1. **Procedural Noise**: Replace flat white snow planes with multi-octave procedural noise (Perlin/Simplex/FBM) for micro-bumps, drifts, and terrain variation.
2. **Normal Maps**: Press tire tracks, footprints, and surface grooves into the snow using normal maps so tracks catch angled light without heavy extra polygon count.
3. **Roughness Map**: Separate glossy and matte surfaces using a roughness map. Give packed ice and wet patches low roughness (glossy highlights), and keep rubber tires, matte vehicle panels, and fresh powder snow at high roughness.

Stage 2: Base Lighting and Contact Depth

1. **Ambient Occlusion (AO)**: Add screen-space or baked ambient occlusion under trees, vehicle chassis, rocks, and snowbank creases so objects look grounded instead of floating.
2. **HDRI Sky**: Replace flat directional colors with an HDRI environment sky map (for example, late-afternoon, dusk, or overcast alpine lighting) to drive realistic ambient fill and coherent mood.
3. **Soft Shadows**: Enable soft shadow filtering (such as PCF/PCSS) so forest trees and terrain cast natural, diffused shadows across the snow road.

Stage 3: Light Interaction and Winter Atmosphere

1. **Planar Reflection**: Apply planar reflections to frozen lakes, ice puddles, or mirror-smooth roads so they reflect surrounding trees, sky, and vehicle headlights accurately.
2. **Subsurface Scattering (SSS)**: Add subtle subsurface scattering (or a lightweight fake wrap-lighting / translucency approximation) so snowbanks glow softly where sunlight or headlights penetrate the edges.
3. **Particles**: Spawn snow spray and roost particles from every wheel based on speed, steering slip angle, and surface type (fresh powder vs. packed ice), plus ambient falling snow.

Stage 4: Speed, Depth, and Cinematic Polish

1. **Volumetric Lighting**: Add volumetric light cones or fog-scattering beams to car headlights and low-angle sunlight so beams cut visibly through snowy air.
2. **Motion Blur**: Add subtle velocity-based or radial motion blur (stronger near screen edges and high-speed ground surfaces) so high speed reads physically instead of feeling static.
3. **Color Grading**: Finish with tone mapping and color grading (ACES Filmic or equivalent) to balance cool blue shadow snow against warm orange/amber headlights and tail lights.

Prompt Template for AI Game Generation

Apply one stage per prompt or pass the checklist explicitly with your target engine:

```
Upgrade the winter scene in [Three.js / Godot / Unity / Unreal] using these exact rendering passes:
1. Procedural noise (FBM) on snow terrain for drifts and micro-variation.
2. Normal maps for tire tracks and road ruts.
3. Roughness map contrasting glossy ice (0.05-0.2) vs matte snow and rubber tires (0.75-0.95).
4. Ambient occlusion under trees, vehicle chassis, and snowbanks.
5. Dusk/evening HDRI sky for environment lighting.
6. Soft shadows cast by trees across the road.
7. Planar reflection on frozen lake/ice surfaces.
8. Subsurface scattering approximation on snow edges.
9. Wheel-based snow particle spray scaled by velocity and slip.
10. Volumetric lighting cones for headlights in winter haze.
11. Subtle motion blur scaled by vehicle speed.
12. ACES tone mapping and cool-shadow / warm-headlight color grading.
Keep target frame rate at 60 FPS and expose tweakable parameters for fog, roughness, and particle density.
```

Gotchas

- **Applying all 12 passes at once without budgets**: In browser/WebGL builds, real-time planar reflections plus full volumetric raymarching can crush FPS. Use half-resolution render targets for planar reflections and billboard/depth-softened cone meshes as lightweight volumetric headlights when needed.
- **Over-bright white snow**: Clamped pure white (`#FFFFFF`) destroys normal map and SSS detail. Cap base snow albedo around `0.78-0.88` with a slight cool tint so highlights and headlight glows retain headroom.
- **Uniform roughness**: If ice and snow share the same roughness, the whole road looks either like plastic or chalk. Always split ice streaks, tire rubber, car paint, and powder snow into distinct roughness ranges.
- **Missing motion cues**: Even with realistic shaders, a racing game feels slow without FOV kick, camera shake, snow particles flying past the camera, and edge motion blur.
- **Skipping order**: Do not tune color grading before HDRI lighting, soft shadows, and roughness maps are in place, or you will bake color hacks over broken lighting.