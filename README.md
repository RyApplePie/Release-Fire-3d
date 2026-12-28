# Release-Fire-3d
yet another AI game, this time a shooter

# Release Fire 3D — v0.12 online movement test

This prototype serves the existing standalone HTML game and a small aiohttp WebSocket relay from a single process.

## Render
- Runtime: Python
- Build: `pip install -r requirements.txt`
- Start: `python server.py`
- Health check: `/health`
- One web service, one process; `PORT` is read from the host environment.
- No database or credentials required. Room state lives in memory and is lost when the process restarts.

Open the HTTPS service link, select Multiplayer, and create a room. Share the link and six-character room code with a friend. Remote-player combat is not synchronized yet. This is a private-room testing prototype, not a production competitive shooter or authenticated service. The bundled HTML also works as an offline game.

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
- No remote damage or authoritative combat yet.
- Test signaling/state/fallback: start server at port 18765; run `node rtc_test.cjs`. This exercises the real game code and WebSocket server using mocked browser RTC data channels. Native browser negotiation still needs a device test.
