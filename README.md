# Release-Fire-3d
yet another AI game, this time a shooter

# Release Fire 3D — v0.9 online movement test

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
