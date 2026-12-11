# IRONCAT ENGINE — Bangla ভবিষ্যৎ উন্নয়ন তালিকা

## ✅ এখন পর্যন্ত সম্পন্ন

- ✅ **গভীর প্রকল্প বিশ্লেষণ:** React, IndexedDB, Three.js ও editor structure পরীক্ষা
- ✅ **৩D ভিত্তি:** Perspective viewport, grid, orbit camera, transform controls ও shadows
- ✅ **Primitive editor:** Box, sphere, plane, cylinder, cone, torus তৈরি ও পরিবর্তন
- ✅ **Scene hierarchy:** Object selection, visibility, rename, delete ও duplicate project
- ✅ **Local project system:** IndexedDB-এ project save/load/rename/delete
- ✅ **GLB/GLTF model import:** ব্রাউজার থেকে 80 MB পর্যন্ত model নির্বাচন ও render
- ✅ **Unlimited model animations:** প্রতিটি imported model-এর জন্য unlimited animation entry
- ✅ **GLTF animation binding:** Clip name, enabled state, loop ও mixer playback
- ✅ **Gemini AI assistant:** Session-only API key, chat interface ও generated scene object support
- ✅ **Gemini scene generation:** AI JSON থেকে primitive scene objects তৈরি
- ✅ **Runtime NPC AI data:** Personality, greeting, knowledge, enable/disable এবং voice mode
- ✅ **Gemini NPC dialogue generation:** Selected object-এর জন্য NPC personality অনুযায়ী dialogue তৈরি
- ✅ **Horror starter scene:** Cabin, trees, door, light ও fog marker
- ✅ **Responsive dashboard/editor layout**
- ✅ **Animation GLB attachment:** প্রতিটি model-এর জন্য আলাদা .glb animation file attach
- ✅ **Animation pro controls:** Clip name, loop, speed ও enabled state
- ✅ **Physics components:** Rigidbody, collider, gravity, mass, restitution ও friction
- ✅ **Character controller:** WASD movement ও configurable speed/jump
- ✅ **Runtime camera modes:** FPS, TPS, Top-Down ও Custom Orbit
- ✅ **Realtime camera settings:** FOV, smoothing, near/far এবং live mode switching
- ✅ **Object components:** Camera, Rigidbody, Collider, Character Controller, Audio, Health ও Script
- ✅ **Parent/child hierarchy:** Inspector থেকে object parent ও nested transform
- ✅ **Sandbox script editor:** JavaScript sandbox iframe, allowlisted controls ও engine transform API
- ✅ **Persistent AI API key:** Browser-local API key safely retained for the user's session/device
- ✅ **Selectable Gemini model:** Flash/Pro model selection saved locally
- ✅ **AI chat autosave:** Per-project chat history and last-saved time
- ✅ **Selected 3D model context:** Chat understands selected model name, file, type and position
- ✅ **Model name persistence:** Imported model name and file name saved with the project
- ✅ **Immersive game preview:** Full-screen Three.js playtest without editor panels
- ✅ **Preview player spawn:** Temporary capsule player when scene has no character controller
- ✅ **Runtime movement and jumping:** Camera-relative WASD, jump, gravity and floor contact
- ✅ **Playable camera modes:** FPS mouse-look, TPS follow, Top-Down and Custom follow
- ✅ **Playtest HUD:** Crosshair, controls help, pause/resume and return-to-editor
- ✅ **NPC interaction prompt:** Press F near an enabled NPC to show its greeting
- ✅ **Runtime pause behavior:** Player input and animation mixers pause/resume together
- ✅ **GLB clip discovery:** Imported model and attached animation GLB clip names are listed
- ✅ **Named animation timeline:** Custom animation names, start time, duration and playback speed
- ✅ **Animation triggers:** Always, walking, jumping, timeline and script/manual triggers
- ✅ **Script animation API:** Sandboxed scripts can call `engine.playAnimation("Walk")`
- ✅ **Script sandbox hardening:** No eval permission, no network access, source-bound messages and bounded transforms
- ✅ **Reusable PBR materials:** Project material library with base color, metalness, roughness and emissive glow
- ✅ **Model material assignment:** PBR material can be shared and applied to imported GLB meshes
- ✅ **AI PBR authoring:** AI can create safe material data and update the selected object's material
- ✅ **AI response validation:** Geometry count, kinds, transforms, colors and material ranges are validated; generated code is not executed
- ✅ **Imported texture color fix:** GLB source material colors/textures stay unchanged unless an explicit model tint or PBR material is assigned
- ✅ **Custom Gemini model registry:** Add display names and Gemini model IDs, then persist, select and remove them locally
- ✅ **AI chat asset controls:** Import a model or attach an animation GLB to the selected model directly from chat
- ✅ **AI asset metadata context:** Gemini receives model/animation filenames and clip names; binary assets remain local and are not sent
- ✅ **Chat gameplay preview:** Launch the full-screen playtest directly from the AI panel

## ⏳ পরের ধাপ

- ☐ **Secure Gemini backend:** API key server-side proxy ও user quota
- ☐ **AI scene diff preview:** AI পরিবর্তন apply করার আগে preview/approve
- ☐ **AI edit existing objects:** শুধু নতুন object না, বর্তমান scene reposition/scale/remove
- ☐ **Prompt preset library:** Horror, forest, hospital, FPS ও puzzle presets
- ☐ **GLTF external texture support:** .gltf + .bin + texture bundle import
- ✅ **Animation inspector upgrade:** speed slider, loop mode এবং enabled state
- ☐ **Animation blending:** Cross-fade controls and visual timeline editor
- ☐ **Animation sequencer:** Keyframe timeline ও clip transition graph
- ☐ **Bone visualization:** Skeleton gizmo ও joint selection
- ✅ **Character controller:** WASD movement এবং configurable speed/jump
- ✅ **First-person / third-person runtime:** FPS, TPS, Top-Down ও Custom camera modes
- ☐ **Combat system:** Attack, health, stamina, damage, inventory এবং respawn
- ☐ **Enemy AI:** Patrol, chase, attack, hearing এবং line-of-sight
- ☐ **NPC runtime chat:** On-screen dialogue, conversation memory এবং Gemini streaming
- ☐ **Voice dialogue:** Browser Speech-to-Text এবং Text-to-Speech
- ☐ **Quest system:** Objectives, triggers, rewards এবং quest journal
- ☐ **Dialogue graph editor:** Branching conversation nodes
- ☐ **Inventory and loot:** Item, drag/drop, crafting ও weight
- ☐ **Save / load runtime:** Checkpoints, JSON export এবং player state
- ☐ **Advanced PBR textures:** Normal maps, image textures, UV controls ও texture painting
- ☐ **Post-processing:** Fog, bloom, vignette, film grain, color grading ও SSAO
- ☐ **Volumetric atmosphere:** Dynamic fog, rain, thunder এবং flickering lights
- ☐ **Lighting presets:** Horror, cinematic, day/night cycle ও shadow quality
- ☐ **Particles:** Smoke, fire, blood mist, dust ও magic effects
- ✅ **Physics foundation:** Gravity, rigid bodies, collider types এবং restitution
- ☐ **Audio engine:** Spatial audio, footsteps, ambience এবং mixer
- ☐ **Terrain system:** Heightmaps, biome painting এবং water
- ☐ **World streaming:** Chunk loading/unloading এবং large open-world support
- ✅ **Scripting foundation:** JavaScript sandbox and animation API
- ☐ **Visual scripting:** Node graph editor
- ☐ **Asset library:** Searchable local/remote asset browser
- ☐ **Prefab system:** Save/reuse composite objects
- ☐ **Scene version history:** Snapshot, restore এবং change timeline
- ☐ **Undo/redo:** Editor-wide transaction history
- ☐ **Project collaboration:** Accounts, roles এবং realtime cloud sync
- ☐ **Publishing:** Web export, itch.io export এবং desktop build

## 🚦 বর্তমান priority

1. Gemini backend proxy ও API security
2. AI scene preview ও existing-object editing
3. Collision-aware character controller
4. Animation timeline ও character controller
5. NPC chat runtime ও quest system
6. Physics, audio ও horror post-processing
7. Publish/export pipeline
