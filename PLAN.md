# Vee Bissa — Keeper of the Harvest

## Brief (the asset) — followed exactly
A 16th-century Sri Lankan raised village grain barn, modelled from scratch in Blender
(`tools/vee_bissa.py`) → `assets/models/vee_bissa.glb`. Origin bottom-centre (y=0), no pedestal.
Six watertight sub-meshes: StonePillars, TimberSleepersDeck, ClaySiloBody, BambooLid,
RoofStruts, ThatchRoofCap. Matte PBR with image textures made in the same script (no baked light).
Reading of sizes: silo body 1.8 m belly x 2.4 m tall; whole barn about 5 m with pillars and roof.

## The game around it (3D)
- **Studio** (first screen): the barn on a flat ground under even neutral light. Orbit, zoom,
  explode into the six parts, wireframe (real quad edges), tap a part to name it, download the .glb.
- **Guard the harvest**: five watches (dawn → monsoon night). Parakeets, rats, toque macaques and
  finally a wild elephant come from every side to steal paddy. Drag to circle the barn (pests hide
  behind it), tap to sling a stone, shake the *thakaya* (bamboo clapper) to scare all pests close by.
- Win: grain left after the fifth watch. Lose: grain reaches zero. Score: paddy saved.
- Controls: mouse drag / touch drag / A-D arrows orbit; click/tap shoot; Space/Enter clapper
  (start on title); Esc pause; wheel / pinch zoom.
- Sound: generated effects (sling, hits, clapper, squeak, squawk, monkey, trumpet, night ambience).
- Riskiest part: the model (watertight, good look) and reading small pests on a phone.
