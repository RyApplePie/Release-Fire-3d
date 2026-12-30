# Release-Fire-3d
yet another AI game, this time a shooter

# Release Fire 3D — v0.14 private-room deathmatch

This prototype serves the existing standalone HTML game and a small aiohttp WebSocket relay from a single process.

## Render
- Runtime: Python
- Build: `pip install -r requirements.txt`
- Start: `python server.py`
- Health check: `/health`
- One web service, one process; `PORT` is read from the host environment.
- No database or credentials required. Room state lives in memory and is lost when the process restarts.

Open the HTTPS service link, select Multiplayer, and create a room. Share the link and six-character room code with a friend. Player combat is available. This is a private-room testing prototype, not a production competitive shooter or authenticated service. The bundled HTML also works as an offline game.

Local testing: `python -m pip install -r requirements.txt`, then `python server.py` and open `http://localhost:8765`.

## v0.10 movement smoothing (previous release)
- 40 Hz client state transmission, 30 Hz room snapshots.
- Timestamped interpolation with a 52–140 ms adaptive client buffer and up to 45 ms capped extrapolation.
- One latest-only snapshot queue per socket; slow clients do not block other recipients.
- Multiplayer HUD reports measured ping and frame rate.

To run the regression checks with a development host on port 18765: `python server.py --host 127.0.0.1 --port 18765`, then in a separate shell run `node network_test.cjs`, `node smoothing_test.cjs`, and `python server_test.py`. Node 22+ required for native WebSocket.

## v0.11 lower-latency update
- Up to 50 Hz client state updates and 50 Hz room snapshots, with unchanged client state suppressed until a 250 ms refresh and idle room snapshots throttled.
- Compact snapshot format negotiated by newer clients; previous protocol-v1 HTML clients continue to receive object snapshots.
- Adaptive movement interpolation starts at 34 ms (previously 52 ms), extends under jitter, and extrapolates for at most 40 ms.
- Conservative frustum culling for remote characters and fountain spray; adaptive graphics optional in the menu. The latter lowers render resolution when FPS stays low and restores quality when stable.

## v0.12 WebRTC direct movement
- Both players must leave Direct connections enabled when joining. Room membership and signaling still use the Render WebSocket.
- Uses unordered, unretransmitted data channels; direct state takes priority over delayed relay snapshots, with per-peer interpolation clock and RTT.
- Failed or unavailable direct connections automatically stay on Render relay. Mixed rooms support direct and relay peers simultaneously. While all links are direct the server receives a warm fallback copy at up to 10 Hz.
- Uses a public STUN endpoint to discover network addresses. Direct peers may learn each other's IP addresses; disable the checkbox before joining to opt out. No TURN service is provisioned, so restrictive networks may need relay fallback.
- Previous release: no remote damage or authoritative combat.
- Test signaling/state/fallback: start server at port 18765; run `node rtc_test.cjs`. This exercises the real game code and WebSocket server using mocked browser RTC data channels. Native browser negotiation still needs a device test.

## v0.13 combat
- Free-for-all, all players are opponents. Rifle, shotgun, pistol, machine pistol, fists, shovel and grenades use existing local hit detection/cover and server-owned health rules.
- Server validates room membership, life generation, shot limits, damage caps, approximate range and grenade fuse; this is not server-authoritative collision, ammo or anti-cheat. Client hit claims are used for responsiveness.
- Reliable server combat results are independent of direct WebRTC movement. Hit confirmation, player health/limb effects, blood, ragdolls, detached parts, and kill/death scores synchronize; visuals are locally simulated rather than bit-identical.
- Three-second automatic respawn with refreshed loadout, healed regions and short spawn protection. Protocol 2 requires all clients to refresh.
- Run `python combat_rules_test.py` and, with the server running on port 18765, `node combat_test.cjs` for combat regression tests.

## v0.14 focus handling
Alt-tab or browser focus loss clears held controls without opening the menu. Escape still pauses. Click the game to recapture the mouse after returning (the capture click does not shoot).

## v0.15 multiplayer respawns and leaderboard
- Follow the local ragdoll with a collision-aware third-person death camera during the three-second respawn countdown.
- Eight authored, floor-height-aware spawn pads per map (including two elevated Open Yard terrace pads). The server prefers the pad farthest from living opponents, and clients draw subtle floor rings at the pads.
- Three seconds of server-owned immunity on first entry and after each respawn; a valid gun, melee, or grenade attack immediately cancels it. Shielded players are marked and damage is rejected before injury or score calculation.
- Live room leaderboard sorted by kills, then fewer deaths; counts survive respawns and reset when leaving the room. No persistent global ranking.
- The reliable combat protocol is now 3; movement packet format and WebRTC routing are unchanged. Refresh all clients after deployment.
- Tests: `node spawn_layout_test.cjs`, `python combat_rules_test.py`, and `node combat_test.cjs` / `node direct_combat_test.cjs` with a local server on port 18765. Death-camera, shield and leaderboard checks use the actual game script in a simulated browser; native WebRTC and visual checks remain device tests.

## v0.16 solid object collision
- Solid box and cylinder tops now support the player using a swept vertical landing test. Walking off an edge causes a normal fall, and jumping from a prop top works.
- Uses the same player footprint for side collision and support, with a spatial grid for nearby colliders. Taller objects still block you from the side; short steps and stairs remain climbable. Jump strength is unchanged.
- Range barrels and counter tops have solid collision; crate caps align with their collider. The multiplayer relay and direct movement accept the higher valid player heights.
- Protocol 4 keeps players on the same collision version. Refresh all clients.
- Run `node object_collision_test.cjs` for landing, walking, jumping, side-blocking, stair, ledge and ceiling tests. Existing network and combat tests continue to cover multiplayer.

## v0.17 ragdoll and detached-limb momentum
- Shared 120 Hz ragdoll solver for offline corpses, detached limbs, and multiplayer corpses uses light time-based air drag rather than heavy per-tick damping.
- Bodies keep their directional velocity in flight, then lose momentum through contact friction and modest impact restitution; fast nodes sweep against solid obstacles to avoid tunneling.
- Both maps use the same solid collision geometry as players, including prop tops and barrels. Removed the four-second online corpse simulation cutoff; bodies sleep only after sustained low-speed supported motion. Later impacts wake a sleeping corpse.
- Existing hit forces, damage, blood dripping, death camera and network protocol are preserved. Ragdoll visuals remain locally simulated.
- Run `node ragdoll_momentum_test.cjs` for airborne momentum, gravity, continued motion after four seconds, solid impacts, natural resting and wake-on-impact.

## v0.18 sniper and minigun
- Primary slot adds Sniper (5 rounds, 25 reserve, 55 base damage, 1.25 s shot interval, 2.8 s reload). Hold aim to zoom and charge over three seconds. Damage scales from the ordinary region-adjusted hit to 100 at full charge at any playable range. Releasing aim, reloading, swapping, firing, death or losing focus clears the charge. Server measures scoped time and reports the charge start to the client; the existing spawn shield still blocks charged damage.
- Minigun (180 rounds, 540 reserve, 5 base damage, 4.4 s reload) accelerates from 8 to 24 rounds/sec over 1.8 seconds of continuous fire. Very wide spread, hip fire only, 62% normal movement speed while equipped; releasing the trigger resets the ramp. The server rate-limits the ramp and handles its low damage. Existing weapon IDs and loadout choices remain stable.
- Distinct first-person/remote models, scope reticle, charge meter, spin rate meter, and touch aim control. Original procedural weapon sounds added.
- Protocol 5 enables the new weapon IDs and reliable scope-state messages. Same movement tick rate, WebRTC direct routing, and combat model as before. All clients must refresh.
- Tests: `node heavy_weapons_test.cjs`, `python combat_rules_test.py`, and with the local host running `node heavy_multiplayer_test.cjs` (actual WebSocket room using simulated browser clients).

## v0.19 heavy weapon balance
- Fully charged sniper damage now depends on hit location: 100 on the head, 80 on the torso and 68 on other segments. Partial charge interpolates to those limits; only a fully charged headshot can eliminate a full-health opponent in one hit. Scope duration is still three seconds.
- Minigun ramps to the same 24 rounds/sec in 2.2 seconds instead of 1.8. Base spread decreases linearly from .145 to .055 as spin increases, and the crosshair follows the tighter spread. The original movement penalty and damage are unchanged.
- Client and server share the new damage and ramp rules. Protocol 6 requires all connected clients to refresh.

## v0.20 Crossfire
- New 68 × 44 m outdoor battlefield. Two six-metre-wide, 2.1 m-deep trenches with end stairs and inner-bank exits; three walkable bridges per trench.
- Central cross-shaped bunker roof 2.4 m above the upper ground, accessible by two staircases. Staggered concrete walls and sandbag barricades in the middle, outer lanes and trenches interrupt sightlines while keeping routes open.
- Eight validated multiplayer spawn pads, offline practice targets, overcast lighting, muddy terrain and two walkable shell craters. Server locks room map for joining players. Protocol 7 requires refreshing all clients.
- Run `node crossfire_test.cjs` for geometry, traversal and line-of-sight tests; `node crossfire_room_test.cjs` with local server on port 18765 for map selection and movement replication.

## v0.21 Crouching and Crossfire cover
- Four tall concrete barriers and four 1.50 m sandbag emplacements around the bunker. The central staircases and bridge approaches remain open.
- Hold Ctrl or toggle C to crouch; touch has a CROUCH toggle. Camera lowers 0.65 m, movement is 55% of walking speed, sprint/jump are disabled while crouched, and standing is blocked under low ceilings. Feet remain on the same supported surface; weapon damage and accuracy are unchanged.
- Bent-leg remote poses, lowered weapons, raycast hitboxes and grenade/self-hit geometry share stance. Server snapshots and direct movement carry a crouched flag; respawns reset stance. Protocol 8 requires a client refresh.
- Run `node crouch_test.cjs`, `node crossfire_test.cjs`, and `node crossfire_room_test.cjs` plus `node rtc_test.cjs` with a local server for stance and regression coverage.

## v0.22 Crossfire wall materials
- Original seamless concrete and timber raster textures generated in the standalone HTML, uploaded once as two 256 × 256 mipmapped textures. No downloads, external assets or additional geometry.
- Weathered concrete, aggregate, pitting, discoloration and fine cracking on solid cover; panel seams and formwork tie marks on the bunker and outer walls; timber grain and exposed earth detail on trench faces.
- Existing sandbags, ground layout, collision, spawn pads, weapon balance and networking protocol 8 unchanged.
- Run `node materials_test.cjs` to check deterministic textures, material isolation and exact geometry preservation against v0.21.

## v0.23 Grenade buff
- Blast radius increased from 5.5 to 8 in-game metres, maximum damage from 84 to 165. Six exposed body samples share the damage, falling smoothly to zero at the edge. A full-health player standing directly over an unobstructed blast dies, including the thrower.
- Expanding shockwave and fading outer boundary use the same 8-metre radius as damage. Existing solid cover still blocks individual damage samples.
- A lethal blast within 2.25 metres of an exposed body sample detaches the head and limb segments, each with independent outward momentum and continuing blood drips; the death camera follows the remaining torso. More distant deaths use normal ragdolls.
- Combat protocol 9; refresh every client. Server owns damage, gib state and kill scores; hit visibility remains client-side as before.
- Run `node grenade_test.cjs` and `python combat_rules_test.py`, plus `node grenade_multiplayer_test.cjs` with the local server on port 18765.

## v0.24 Offline bot skirmish
- Choose **Bot skirmish** from the offline mode selector. Configure 1, 2, 3, 4 or 6 AI opponents and Easy, Normal or Hard difficulty. Target practice remains the default and retains its original controls.
- Bots have rifle, pistol, shotgun or machine pistol loadouts, finite magazines, reload times, reaction delays, injury penalties, line-of-sight checks, strafing and collision-aware pathfinding with multiple floor elevations. They seek nearby cover when hurt or reloading. All bots oppose the human player; this is not bot-versus-bot free-for-all.
- Bot deaths use existing ragdolls, injury and gib effects. Bots respawn after four seconds; the player respawns after three seconds with fresh equipment and two seconds of protection from bot fire. HUD shows kills and deaths. F restarts the skirmish.
- AI simulation is local only. Online rooms remain human-only and protocol 9 is unchanged. Use the live service or standalone HTML.
- Run `node bots_test.cjs` and, with a local server on port 18765, `node bots_room_test.cjs`.

## v0.25 First-person weapon animations
- Weapon-specific firing impulses and recovery, animated rifle charging handle, pistol slides, shotgun pump and support hand, and sniper bolt and firing hand.
- Staged detachable magazine reloads on the rifle, pistol, machine pistol and sniper; repeated visible shell insertion on the shotgun and a moving ammo drum on the minigun. Support hands follow the animated parts.
- Outgoing weapon lowers before the incoming weapon raises, with directional mouse-look sway, subtle breathing, sprint lowering and landing movement. Minigun barrels accelerate and coast down visually.
- Short-lived ejected cases and scaled muzzle flashes. Animation is cosmetic: original fire rates, damage, aim, ammo/reload duration, movement rules, grenade release and network protocol 9 remain unchanged. Sniper bolt movement is visible while unscoped.
- Run `node weapon_animation_test.cjs` for viewmodel and gameplay timing checks, plus `node heavy_weapons_test.cjs` and the usual multiplayer tests.

## v0.26 First-person melee animation overhaul
- Alternating jabs snap out and recover; hooks wind up to the side, sweep through contact and follow through across the body, with a supporting off-hand pose.
- The shovel has distinct heavy swing and long thrust keyframes, two connected hands, a sliding support grip and a broadside blocking stance.
- Kicks lift the knee, extend the boot and retract the leg; both fists and shovel shift out of the way. Guarded hits visibly recoil and settle. Arm joints bend with the hands and include subtle look sway, movement, landing and holster motion.
- All animation contacts use the original melee hit fractions; damage, reach, duration, cooldown, block strength, knockback and protocol 9 are unchanged. The new animations are first-person only.
- Run `node melee_animation_test.cjs` to check strike frames, animated poses, blocking and reset behavior; `node weapon_animation_test.cjs` for the previous weapon animations.

## v0.27 Power-ups

- Three pickups spawn at randomly chosen, collision-tested navigation points on each map. Taken pickups return after eight seconds at random points; types and locations are shared by all clients online.
- Rapid Fire doubles projectiles per shot without consuming extra ammo and halves reload duration for 15 seconds. Speed Boost doubles movement for 15 seconds. Both refresh rather than stack.
- Shield has 50 HP and absorbs the whole incoming attack, including the hit that breaks it. Laser Cannon is a one-use pickup: press L or 5 (LASER on touch) to charge for 1.5 seconds. A ground warning shows the 3.6 m beam path, then the laser crosses the map through cover, gibbing unshielded targets. A shield absorbs the beam and is consumed. Spawn immunity remains intact.
- Online pickup ownership, shield damage and laser timing/hits are server-controlled. Offline bots don't collect power-ups yet. Client/server protocol 10; refresh all browsers.

## v0.28 Physical hit reactions

- Adds regional spring-driven reactions on living practice targets, bots and remote players. Impacts travel through nearby joints, with distinct head, torso, arm and leg responses. Damage strength and attack type scale the reaction; sustained fire is bounded and the pose naturally settles.
- A lightweight constraint pass preserves animated bone lengths as much as possible; weapon position follows the grip. Rendered character hitboxes use the same reacted pose. First-person viewmodel receives a small directional flinch without changing camera aim or movement input.
- Multiplayer uses existing server-confirmed damage events, including actual limb groups. No extra movement packets, no effect from shields or spawn-protected hits, and reactions clear on respawn. Existing lethal ragdoll and gib behaviour stays intact. Protocol 10 unchanged.
- This is a hybrid visual/pose system, not full active ragdolls: no new knockdowns, movement forces, stamina or damage rules.

## v0.29 Locomotion animation overhaul

- Velocity-driven procedural locomotion for practice targets, bots, local combat poses and remote players: breathing idles, forward and backward walks, diagonal movement and strafing, speed-blended running, lowered crouch locomotion, airborne leg tuck/extension and landing compression.
- Separate stance and swing phases, distance/speed-driven cadence, knee bend solved with two-bone IK, bounded foot reach, hip bob/sway, upper-body lean and counter-swing, and held weapons following the upper body. First-person weapon bob uses actual locomotion rather than just input; the player controller, camera aiming and movement speeds are unchanged.
- Existing melee/weapon poses and regional hit reaction springs layer on the locomotion pose. Rendered hitboxes follow the animated geometry. Death ragdolls inherit the current pose.
- Remote movement is inferred from interpolated positions, not extra packets; animation phase is client-side. No protocol change (10). Crouch clearance still changes immediately for gameplay; foot contacts are approximate on uneven geometry, not terrain-locked IK.

## v0.30 Third-person weapon handling and multiplayer colours

- Animated hip/ADS transitions, individual gun recoil, shotgun pump, sniper bolt, reload hand movement and visible magazine handling, weapon lowering/raising and outgoing/incoming weapon models. Bots use the same gun poses. Melee strike, guard, kick and shovel poses layer over locomotion and regional hit reactions.
- Pick one of eight clothing/headband colours before creating or joining a room. The relay stores the selection for the room membership; it remains on ragdolls, detached parts and respawns. Spawn protection has a separate ground marker.
- Cosmetic reload and switch phase are bundled with the existing movement snapshots and direct channel. No additional message cadence or changes to weapon damage, reload speed or fire rate. Protocol 11 requires all clients to refresh.
- Tests: `node handling_test.cjs` and `node handling_room_test.cjs` (latter requires local host).

## v0.31 Physics-driven death transitions

- Normal lethal hits transfer the exact living pose, locomotion velocity and existing regional reaction velocity to the ragdoll. Short-lived relative joint braces fade over roughly 170–340 ms; the affected region supplies a directional impulse and leg hits cause the knees to yield. No scripted death clips or world-anchored pose constraints.
- Powerful shotgun/sniper headshots, high-energy explosions, laser and gib deaths immediately use unconstrained ragdolls. Existing collisions and damage rules remain unchanged.
- The held gun or shovel drops as a three-point physical cosmetic object, retaining movement and colliding with map geometry. It cannot be collected and does not change ammunition or inventory. Unarmed players and grenade holders do not spawn cosmetic drops.
- Death camera transitions from first person to the existing collision-aware ragdoll-follow camera. All effects are locally simulated from the same confirmed combat event; no new messages or protocol change (11). Exact physical poses may differ slightly between clients.
- Run `node death_transition_test.cjs` and the existing multiplayer combat and ragdoll momentum tests.

## v0.32 Gore overhaul

- Directional blood bursts with mixed fine spray and larger elongated droplets, velocity-dependent surface splats, wall streaks, and layered bullet impact marks. A batched low-poly particle renderer reduces draw calls; effects remain capped at 1,800 particles.
- Region-local wound marks and blunt-hit bruises follow living poses and ragdolls. Recent wounds drip for a short time and are copied onto corpses; new characters have clean clothing. Mark counts are capped per character.
- Growing blood pools form beneath injured corpses and detached pieces, leaving a trail when the body moves. Pool growth updates existing surface-decal slots rather than creating new geometry each tick. Stylised dark-red cut surfaces are visible on severed parts and attached stumps.
- Existing effects toggle hides the blood and wound visuals. The server still authoritatively decides damage, deaths, shields, and dismemberment. Gore is cosmetic and locally simulated; no new packets or protocol changes.
- Run `node gore_test.cjs`, the existing grenade/ragdoll tests, and the live-room combat regression for wound persistence and clean respawns.

## v0.33 Progressive visible injuries and blood transfer

- Regional damage progressively discolours skin and clothing at four severity levels, expands persistent wound marks, and adds damage coverage. Unaffected regions and selected clothing colours remain recognisable. The same damage presentation applies to players, bots, practice targets and corpses; first-person hands also reflect arm injury.
- Blood pools, splats and smears can contaminate feet, leading to diminishing heel/toe footprints while walking. A limited spatial index and surface-height checks prevent pickup through floors or from standing/jumping in place. Footprints do not seed more pickups.
- Bloody ragdolls leave directional contact smears while sliding. Nearby confirmed impacts can stain other characters' clothing; actual melee hits accumulate blood on fists or the shovel, and dropped shovels retain their blood.
- Cosmetics are preserved on ragdolls and reset on a new life. They do not affect health, movement, damage or ammunition. The existing blood effects toggle controls their presentation. No changes to the server wire protocol (11); movement-derived stains are locally simulated and may differ across clients.
- Run `node blood_transfer_test.cjs` and `node blood_transfer_room_test.cjs` with the local relay for multiplayer.

## v0.34 City — The Intersection
- Largest map, 96 x 66m including the surrounding walls. Five asymmetric buildings, four accessible second floors, open windows, stairs and furnished interiors.
- The main building has a real basement, connected to the single-storey annex by an underground tunnel. Both ends have walkable stairs; collision and blood surfaces work above and below the street.
- Eight vehicles, street furniture, ten spawn pads, randomized power-up pads on three levels and layered bot navigation.
- Test with `node city_test.cjs` and, with the host on port 18765, `node city_room_test.cjs`.

## v0.35 City — rainy-night visual overhaul
- City is scaled to 90% of its previous width and depth (86.4 x 59.4m footprint, down 19% in area). Heights, layout, player size, stair access and underground routes are preserved.
- Clean tile paving, muted navy facades, colorful block-shaped vehicles, yellow road accents, warm/cool window lights, distant towers, rain and animated puddle ripples. Rain is a single depth-tested batch and does not enter covered buildings or the basement.
- Protocol 12 ensures clients with the old City geometry cannot join mismatched rooms; refresh to v0.35 for multiplayer.

## v0.36 City — geometry refinements
- Skyline towers and their light panes now have clearance outside the entire arena boundary, including all four corners.
- Playable-building window count reduced from 87 to 43, with all existing doors retained; background window density also halved.
- Main basement reduced from 28 x 21 to 27 x 11 design metres before the map's 90% scaling (49.5% less floor area). Both staircases and tunnel retained. Basement furniture, lighting and pickup pad repositioned.
- Protocol 13 requires matching geometry; refresh all multiplayer clients.

## v0.37 — weapon expansion
- Rocket Launcher: swept projectile, 5.2m splash, direct-hit bonus and lethal direct-hit gib; reduced self damage and upward rocket jump. Low-health rocket jumps can gib the shooter.
- Crossbow: fast swept bolt, entire arm/leg disabled on hit, lethal headshots detach the head and pin it when a surface is behind the target.
- Revolver: 6 rounds, slower reload, G (or mobile FLIP) plays a cosmetic spin.
- Baseball Bat: swing and heavy swing with high knockback; Knife: quick slash and thrust. Both retain directional block and kick.
- Molotov: glass projectile and 6.6s fire zone, with repeated damage and a short stagger/flail before ragdoll on fire death.
- Protocol 14; all clients need the new release. Projectile launches and impacts are relayed, with host-owned health and validation of impact tokens and damage. As before, client hit detection is not authoritative anti-cheat.

## v0.38 — weapon refinements
- Rocket splash 105 → 92 (~12% lower); direct bonus 64 → 58 (~9% lower). Blast radius and jump impulse unchanged.
- Reload now aligns the round with the rear opening, inserts it axially until it disappears into the tube, and returns the support hand. Replicated pose uses the same path.
- Crossbow pins require a real surface intersection; server-confirmed pins are checked again locally. Unpinned lethal headshots carry the bolt with the falling head; other character-hit bolts fall instead of floating.
- Bat uses an upright ready stance beside the face in first and third person, with separate swing and recovery keyframes.
- Protocol 15; refresh all multiplayer clients.

### v0.39 — rocket knockback and bat handling
- Rocket jump upward impulse 11.9 (was 10.8); lateral impulse 9.1 (was 8). Damage and blast radius unchanged.
- Surviving enemies take a distance-scaled horizontal blast impulse up to 4, with existing collision handling. Self jumps remain distinct.
- Bat rests closer and leans toward the player. Its blood stains are irregular barrel-local surface meshes shared across first-person, third-person and dropped weapon rendering.

### v0.40 — City cover and utility loadouts
- City: eight additional street cover clusters, including two vehicles, plus room partitions with real door openings in selected buildings. Original stairs, tunnel, basement, windows, spawn and power-up pads retained.
- Sawn Off (secondary): two shells, ten pellets, 6.4 base damage per pellet, 66 damage ceiling, 25-unit reach and steep falloff. Airborne shots impart 10.1 units of reverse impulse, with no ground recoil movement. Break-action reload and first/third-person models.
- Medical Station: three throws; 10.5-second station, 4.1-unit radius, 9 HP and partial attached-region/eye recovery every .85 seconds. Both players and offline AI can benefit; detached limbs do not regenerate.
- Mustard Gas: three fictional gas canisters, .7-second delay, expands to 4.5-unit radius, 10.5-second station life, 4 HP per .62 second exposure tick. Opaque stylized cloud, temporary screen blur and sway that persist briefly after leaving. Walls interrupt exposure and line-of-sight claims.
- Online effects use the existing validated projectile/zone claim system, with server-owned HP, injury recovery, kills, shield absorption and throwable supply. As with Molotov, the thrower's client reports visible actors; it is not a fully server-simulated volume. Protocol 17; refresh all clients.

### v0.41 — City interiors, healing visuals, gas rendering
- Nine distinct building-floor plans use authored partitions and varying furniture, with protected clearances for 93 facade and room openings. Existing stairs, landing areas, basement/tunnel and pickup positions remain clear. Interior clearance tests compare each wall and furniture footprint to every protected opening prism.
- Sawn Off vertical impulse 8.3 (was 10.1), horizontal impulse unchanged at 10.1.
- Medical station pulses now emit mint-green rising/radiating particles, rendered in one dynamic geometry batch with obstruction checks.
- Gas no longer applies a CSS blur to the canvas. Exposure uses stable reduced render resolution with smooth scaling, and dense gas draws an opaque yellow fog backdrop and the first-person weapon without rendering the obscured scene. Gas cloud geometry uses 420-vertex puffs (was 1,296), eight edge puffs (was eighteen), frustum/distance culling and cached local-grid occlusion. Player exposure queries are sampled approximately 15 times a second instead of 120, with unchanged damage timing and lingering sway.
- Instrumented City test: 531 normal-frame draw calls vs 52 while inside dense gas. This measures rendering workload, not FPS on a player's device. Multiplayer protocol 18 due to changed City collision; refresh all clients.

## v0.42 — Skyscraper
- Three themed floors (reception/security, offices, executive lounge), based on the chosen corridor layout. Floor 2's F room is removed and replaced by circulating hallway space.
- West staircase provides permanent access between all floors. Two floor openings provide one-way drops. Selected facade windows are physically destructible; the south gondola connects floors 1 and 2 by ladder, while other exterior falls are lethal. Hold Jump near the ladder; break the destination glass to enter.
- Press E (touch: USE) in the east elevator cabin to ride the 1→2→3→2→1 cycle; approach a landing panel to call the cabin. The cabin travels physically, carries riders, and has a traversable roof hatch. Rockets/grenades can breach external landing doors. Falls below the cabin and roof crushing are lethal; roof crush uses the existing dismemberment system.
- Lift state, accepted attacks that break glass/doors, and environmental deaths are server-owned. Late joiners receive current state. Protocol 19; refresh all browsers. Existing client-predicted movement remains in place; bots use the stairs, not interactive lift or ladder.
- Geometry and scripted traversal tests cover stairs, drop, ladder, roof hatch, elevator cycle, crush, lethal shaft, spawn/power pads and bot paths. Two-client tests cover door/window synchronization, elevator call/ride, late join, hazard death and respawn. Manual visual/device playtesting is still recommended.

## v0.43 — Skyscraper doorway layout
- The 42 marked room openings across the supplied floor plans are now the only interior room doorways (15 / 12 / 15). Unmarked room boundaries are solid, including room-to-room boundaries except the marked connection on floor 1. Floor 2 room F remains removed as previously requested.
- The elevator, staircase, breakable facade, gondola and drop holes remain unchanged. One executive lounge sofa shifted slightly to provide clear access through its new door.
- Collision protocol 20; refresh all browsers. The automated map test checks every marked and unmarked room edge, approach clearance, room connectivity and existing elevator/stair traversal.

## v0.44 — Skyscraper revised annotated plans
- Floor 1: three new room doorways. Floor 2: six added doorways, two crossed-out doorways closed. Floor 3: four doorways added and four full-height corridor walls added at the dark green marks.
- All 53 room doorways and four extra walls use real collision geometry. All room tiles remain connected; the staircase, lift, facade and gondola remain unchanged.
- Multiplayer collision protocol 21; refresh browsers.

## v0.45 — Skyscraper exterior and major visual fixes
- Twenty additional decorative storeys extend the tower to a physical street 72 m below the three playable floors. Street markings, lamps, a layered night city skyline and procedural lit facade windows are batched or shader-rendered.
- Broken lower stairs and the elevator shaft continue to street level. Ragdolls gib on first street contact; exterior hazards allow 6.5 seconds for the death camera before respawn. Elevator crush timing is unchanged.
- All 53 marked doors, four extra corridor walls and the three playable floor layouts remain unchanged. Collision protocol 22; refresh every browser.

## v0.46 — Skyscraper seams and stair landings
- Continuous walls now bridge the full floor-to-floor height, sealing the facade, stair annex and elevator shaft seams while retaining the marked door/window openings.
- West and east stair turning platforms are now 2.4 m and 2.2 m deep (previously 2.0 m and 0.8 m). Both flights retain 22 steps; the broken stair starts at the new landing edge.
- Regression tests cover all seam heights, landing clearance and the complete floor-to-floor turning route, including original street-impact hazards. Collision protocol 23; refresh all clients.

## v0.47 — Skyscraper interior wall cap fix
- Interior room partitions and doorway lintels stop at the underside of the next 18 cm slab, preventing coplanar wall tops appearing through the floor above. Exterior, shaft and stairwell seam closures and wider landings remain intact.
- Regression test validates all 275 partition caps, alongside the existing seam and traversal checks. Collision protocol 24; refresh all clients.

## v0.48 — Skyscraper texture overhaul
- Reception: dark grey granite grid, pale plaster walls and charcoal base trim. Offices: alternating blue-grey carpet tiles, off-white painted walls and grey skirting. Executive lounge: walnut herringbone flooring, warm plaster and brass-accented walnut wainscot.
- Stairwell: light terrazzo stone, dark anti-slip strips and painted walls. Elevator: walnut panelling and matching parquet floor; textured walls track the moving cabin. Added acoustic-tile ceiling treatment.
- Original procedural materials reuse the existing mipmapped grain textures; no external downloads or texture uploads per frame. The five maps' collision geometry, door layouts, lift and hazards remain unchanged. Protocol 24 remains compatible (refresh to see textures).
- Tested actual GLES shader compilation/linking/rendered material samples, collision equivalence against v0.47, and the original Skyscraper tests.

## v0.49 — Skyscraper room furnishings
- Purpose-built assemblies in all 26 rooms: reception counter, security monitoring stations, workstation desks with chairs, monitors and accessories, waiting sofas, archive cabinets, equipment shelves, lockers, printing stations, server racks, break-room appliances, executive desks, central multi-seat workstation clusters, lounge groups, meeting tables, walnut consoles and planters.
- 128 furniture assemblies, built from original stylised geometry sized for the 1.77 m player. Major components have physical collision and projectile surfaces; accents are static batched details.
- Placement reserves all cell-center walking lanes, door and window approaches, spawn/power pads, and vertical openings. Regression tests validate 340 walk routes, 29 window approaches, all existing 53 doors and staircase/lift routes. Protocol 25; refresh all clients.

## v0.50 — Skyscraper body-height cover
- Added freestanding 1.91 m acoustic partitions, storage cabinets and executive privacy screens in available room space, plus a full-height cupboard in the narrow executive waiting room.
- Office workpods have 1.90 m solid dividers; selected lounge seats have 1.88 m privacy backs; filing cabinets reach 1.86 m. Original furnishings, materials and routes are retained.
- Cover is solid to players, projectiles and ragdolls. Collision layout is deterministic. Multiplayer protocol 26 requires all players to refresh.

## v0.51 — Skyscraper lighting and ambient occlusion
- Neutral reception, cooler office lighting, warmer executive fixtures, muted stairwell lights, warm moving elevator, soft blue spill from windows.
- The standalone HTML bakes a single 512×512 RGBA atlas once from the room plan, fixture positions, windows and static solid footprints. It approximates contact occlusion near walls and furniture without screen-space AO or shadow-map passes. Characters and viewmodel respond to local light; room fixtures are decorative only.
- Short muzzle and explosion flashes brighten nearby surfaces using one bounded dynamic light. Dynamic light does not cast shadows; no changes to gameplay or collision. Protocol 26 remains compatible.

## v0.52 — Skyscraper interactive objects
- Room plaques, hallway noticeboards, office accessories and 11 wall-mounted extinguishers.
- 152 breakable ceiling fixtures, 124 destructible furniture/cover assemblies and 61 movable chairs. Furniture has hit points; destruction removes the original mesh and collision and scatters limited visual debris.
- Lights switch off locally, with affected-floor lighting and occlusion rebaked on demand. Extinguishers release a temporary translucent white powder cloud without the mustard-gas health, vision or AI effects.
- Chairs use lightweight rolling, friction-like ease-out and a tipped pose on strong strikes; collisions stop motion at structural obstacles. Players can push them and bullets, melee and explosions can move them. This is bounded approximation rather than a full rigid-body stack simulation.
- Room-authoritative prop state, validated attacks, chair pushes and late-join snapshots; the deterministic prop manifest is shipped with the relay. Protocol 27.

## v0.53 — Loadout menu
- Large responsive arsenal alongside the existing map and multiplayer controls. Four tabs, category-organized weapon choices, equipped selection indicators and a 3D inspection display.
- All 18 selectable weapons use the original game geometry in a separate, on-demand WebGL viewport; drag or use arrows to orbit, and reset the view. Models are clean and ammo-independent. No preview drawing during gameplay.
- Existing loadout persistence, combat, ammunition and protocol 27 are unchanged.

## v0.54 — Arsenal expansion
- Primary: compact high-rate SMG, short flame cone and alternate burning-oil projectile, semi-auto marksman rifle, ricocheting piercing sawblade launcher.
- Secondary: paired pistols discharge two rounds per shot; precision ninja-star burst consumes three units directly from reserve (no reload). Stars use fast ray intersections with travelling star visuals.
- Brass knuckles use jab / uppercut / block / lunge (V, 2.4 s cooldown); sledgehammer uses swing / crush / block / shove (V). Crush slows the attacker during wind-up and destroys characters on a lethal hit; shove temporarily slows the target.
- Proximity mine lands and arms after 0.75 s, lasts 35 s, triggers on any nearby player including its owner. Shockwave grenade uses a timed/impact blast with minimal self-damage, strong directional launch and reduced enemy air control for 1.8 s.
- Oil puddles last 7 s, slow and burn actors; direct contacts apply a lingering burn and slow. Server validates new weapon attacks, projectile tokens and periodic burning, with late-join snapshots for persistent oil and mines. Like existing projectiles, authoritative damage relies on client-reported intersections rather than full server-side world collision. Bots use horizontal knockback rather than full airborne control. Protocol 28.

## v0.55 — Arsenal refinements
- Flying sawblade discs spin horizontally. Oil projectile contacts throw a bounded burst of hot oil droplets at the actual impact point before leaving a burning puddle; contacts replicate online.
- Open-frame marksman optic preserves the aiming sightline. Ninja stars sit in the player's grip and fire three separate rounds 160 ms apart, consuming one reserve unit per round.
- Sledgehammer rests upright, both grips are attached to camera-side arm IK, and crush raises the hammer vertically before a straight downward slam. Third-person poses use the same track.
- Shockwave grenades burst on the first solid surface or actor hit rather than bouncing or detonating on a timer. Protocol 29.

## v0.56 — Reload handling and shockwave launch
- SMG: magazine removal, replacement and charging handle. Flamethrower: detachable paired fuel-canister assembly and valve operation. Sawblade launcher: hinged access cover, stacked blade cassette exchange and feed cycle. Dual pistols: staggered waist-assisted magazine swaps, with both hands remaining on their respective pistols.
- The normalized reload phase drives corresponding first-person and networked third-person parts and hands. Reload durations, ammo accounting and rapid-fire reload modifiers are unchanged.
- Shockwave impacts provide a more noticeable upward launch to enemies across the blast radius, including bots and practice targets. Airborne actors use support, ceiling and side collision before returning to ground-based behavior. Shielded online impacts preserve the movement validation allowance. Self-launch and damage are unchanged. Protocol 30.

## v0.57 — Room settings and second gondola
- Opposite-side north gondola connects floors two and three through breakable windows. The original south route remains.
- Room creator controls map and match settings; host ownership passes to the next member when the host leaves. Map changes reset the round, scores, spawn protection and loose objects while retaining players and room code; life and map generations reject stale events.
- Damage and gravity multipliers, infinite reserve (optional infinite throwables), powerups and functional limb injury effects can be changed by the host or in offline practice/bot skirmish. Rules apply immediately, while map changes start a fresh round. Reloading still matters with infinite ammo. Damage multipliers affect conventional combat, not guaranteed-kill laser or map hazards. Visual injuries and detachment remain with impairment disabled. Protocol 31.


### v0.57.1 hotfix
- Reserve the second gondola windows and their approach when placing furniture, keeping the TV clear of the access route.
