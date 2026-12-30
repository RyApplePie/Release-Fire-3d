"""Release Fire 3D v0.57.1 - movement-only room relay, Python 3.10+."""
import argparse
import asyncio
import json
import math
import os
import secrets
import time
from pathlib import Path
from aiohttp import web, WSMsgType
import combat
import powerups
import sky_rules
import sky_props_rules

PROTOCOL = 32
MAX_PLAYERS = 8
MAX_ROOMS = 8
TICK_HZ = 50
TICK = 1 / TICK_HZ
VERSION = "0.57.1"
MAX_CONNECTIONS = 32
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
# Authored, collision-tested map spawn pads: x, eye height, z, inward yaw.
MAPS = {
    "skyscraper": {"bounds": (-33,23,-18,19,12), "spawns": sky_rules.SPAWNS},
    "city": {"bounds": (-42.525,42.525,-29.025,29.025,18.2), "spawns": [(-39.6, 4.95, -27.0, 2.5), (40.5, 4.95, -27.0, -2.5), (-39.6, 4.95, 15.3, 1.5), (41.4, 4.95, 27.0, -0.9), (-10.8, 4.95, -26.1, 2.8), (12.6, 4.95, 27.0, 0), (-27.0, 4.95, 2.7, 1.5), (36.0, 4.95, 3.6, -1.5), (0.0, 4.95, -26.1, 3.14), (0.0, 4.95, 26.1, 0)]},
    "crossfire": {
        "bounds": (-33.25, 33.25, -21.25, 21.25, 15.0),
        "spawns": [(-30,3.75,19,1), (30,3.75,-19,1-math.pi),
                   (30,3.75,19,-1), (-30,3.75,-19,math.pi-1),
                   (-5,3.75,20,0), (5,3.75,-20,math.pi),
                   (-29,3.75,-3,math.pi/2), (29,3.75,3,-math.pi/2)],
    },
    "yard": {
        "bounds": (-29.25, 29.25, -19.25, 19.25, 13.0),
        "spawns": [(0,1.65,16.5,0), (0,1.65,-16.5,math.pi),
                   (-17,1.65,-9,1.0), (17,1.65,9,-2.0),
                   (-17,1.65,9,1.0), (17,1.65,-9,-2.0),
                   (-24,4.05,0,math.pi/2), (24,4.05,0,-math.pi/2)],
    },
    "range": {
        "bounds": (-17.2, 17.2, -39.2, 11.2, 5.9),
        "spawns": [(0,1.65,7.5,0), (0,1.65,-37.5,math.pi),
                   (-15,1.65,-29,1.0), (15,1.65,-34,-1.5),
                   (-15,1.65,-3,1.0), (15,1.65,5,-1.5),
                   (-8,1.65,-17,1.5), (8,1.65,-8,-1.5)],
    },
}

RULE_DEFAULTS={"damage":1,"gravity":1,"ammo":"off","powerups":True,"injuries":True}
def validate_settings(raw):
    if not isinstance(raw,dict) or set(raw)!=set(RULE_DEFAULTS):raise ValueError("Invalid match settings.")
    for key,options in (("damage",(.5,1,1.5,2)),("gravity",(.5,.75,1,1.5))):
        if type(raw[key]) not in (int,float) or raw[key] not in options:raise ValueError("Invalid "+key+".")
    if raw["ammo"] not in ("off","ammo","all") or any(type(raw[k]) is not bool for k in ("powerups","injuries")):raise ValueError("Invalid match settings.")
    return dict(raw)

def configure_room(room,player,d,now):
    if player["state"]["id"]!=room["host"]:raise ValueError("Only the host can change match settings.")
    settings=validate_settings(d["settings"]) if "settings" in d else dict(room["settings"])
    mapkey=d.get("map",room["map"])
    if not isinstance(mapkey,str) or mapkey not in MAPS:raise ValueError("Unknown map.")
    changed=mapkey!=room["map"]
    old=room["settings"];room["settings"]=settings
    if changed:
        room["map"]=mapkey;room["epoch"]+=1
        room.pop("sky",None)
        if mapkey=="skyscraper":room["sky"]=sky_rules.initial()
        powerups.init(room)
        pads=MAPS[mapkey]["spawns"]
        for i,p in enumerate(room["players"].values()):
            st=p["state"];x,y,z,yaw=pads[i%len(pads)];life=p["combat"]["life"]+1
            p["combat"]=combat.new_combat(life);p["combat"]["protected_until"]=now+combat.SPAWN_PROTECTION if st["ready"] else 0
            p["grenades_pending"]={};p["projectiles_pending"]={};p["attack_deadline"]=now;p["attack_seq"]=-1;p["special_burst"]=(-10,0);p["last"]=now;p["last_spawn"]=(x,y,z,yaw)
            st.update(x=x,y=y,z=z,yaw=yaw,pitch=0,weapon=0,walk=0,aim=0,guard=0,move="",phase=0,shots=0,crouched=False,reload=0,swap=0,life=life,t=server_time())
            if p["outbox"].full():p["outbox"].get_nowait()
    elif old["powerups"]!=settings["powerups"]:
        powerups.init(room)
        for p in room["players"].values():
            p["combat"].update(shield=0,rapid_until=0.,speed_until=0.,laser=False)
    room["revision"]+=1
    return {"type":"configured","epoch":room["epoch"],"host":room["host"],"settings":settings,"map":mapkey,"sky":room.get("sky"),"spawnPoints":MAPS[mapkey]["spawns"],"players":snapshot(room),"t":server_time(),"rtcPeers":rtc_peers(room),"combat":combat.roster(room),"pickups":powerups.public(room)}

def choose_spawn(room, player=None):
    """Maximize distance to the closest living player; avoid reusing last pad on ties."""
    others = [p["state"] for p in room["players"].values() if p is not player and p["combat"]["hp"] > 0]
    pads = MAPS[room["map"]]["spawns"]
    def score(pad):
        x,y,z,_ = pad
        distance = min((math.dist((x,y,z),(o["x"],o["y"],o["z"])) for o in others), default=100)
        return (distance, pad != (player or {}).get("last_spawn"))
    return max(pads, key=score)

HTML = Path(__file__).resolve().with_name("Release_Fire_3D_v0.57.1.html")
PACKED_KEYS = ("id", "name", "x", "y", "z", "yaw", "pitch", "weapon", "walk", "aim", "guard", "move", "phase", "shots", "ready", "t", "life", "crouched", "color", "reload", "swap")
PLAYER_COLORS = {"red", "blue", "green", "gold", "purple", "orange", "teal", "white"}
MOVE_NAMES = {"", "jab", "hook", "swing", "poke", "kick", "throw", "batSwing", "batHeavy", "slash", "stab","knuckleJab","uppercut","lunge","hammerSwing","crush","shove"}


def number(v, low, high):
    if type(v) not in (int, float) or not math.isfinite(v) or not low <= v <= high:
        raise ValueError("Invalid number")
    return float(v)


def player_name(value):
    if not isinstance(value, str):
        raise ValueError("Enter a player name.")
    name = "".join(ch for ch in value.strip() if ch.isprintable())[:20].strip()
    if not name:
        raise ValueError("Enter a player name.")
    return name


def snapshot(room):
    return [p["state"] for p in room["players"].values()]


def packed_snapshot(players):
    # Positional arrays drop repeated field names. Preserve exact validated data.
    return [[p[k] for k in PACKED_KEYS] for p in players]


def rtc_peers(room):
    return [pid for pid, p in room["players"].items() if p["p2p"]]


def server_time():
    return round(time.monotonic() * 1000, 3)


def encode(payload):
    return json.dumps(payload, separators=(",", ":"), allow_nan=False)


async def send_encoded(ws, payload):
    if ws.closed:
        return
    try:
        await asyncio.wait_for(ws.send_str(payload), 1.0)
    except (asyncio.TimeoutError, ConnectionError, RuntimeError):
        await ws.close()



async def send(ws, payload):
    await send_encoded(ws, encode(payload))


async def room_event(room, payload):
    # Reliable combat events are distinct from latest-only movement snapshots.
    payload={**payload,"epoch":room.get("epoch",0)}
    await asyncio.gather(*(send(p["ws"], payload) for p in list(room["players"].values())), return_exceptions=True)


async def snapshot_writer(ws, queue):
    # Each socket has its own bounded mailbox. A slow recipient cannot stall
    # the room tick or build an unbounded queue of outdated snapshots.
    while not ws.closed:
        await send_encoded(ws, await queue.get())


def make_app(html=HTML):
    app = web.Application(client_max_size=4096)
    rooms = {}
    sockets = set()
    connection_times = []

    async def index(request):
        if not html.is_file():
            return web.Response(status=404, text="Keep Release_Fire_3D_v0.57.1.html next to server.py.")
        return web.FileResponse(html, headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "SAMEORIGIN"})

    async def health(request):
        return web.json_response({"game": "Release Fire 3D", "protocol": PROTOCOL, "version": VERSION, "tick_hz": TICK_HZ, "rooms": len(rooms)})

    def new_code():
        while True:
            c = "".join(secrets.choice(ALPHABET) for _ in range(6))
            if c not in rooms:
                return c

    async def websocket(request):
        # Bound public prototype capacity and handshake churn without relying on
        # untrusted forwarding headers or a database. These are not anti-cheat.
        now = time.monotonic()
        connection_times[:] = [stamp for stamp in connection_times if now - stamp < 60]
        if len(connection_times) >= 100:
            raise web.HTTPTooManyRequests(text="Host is busy. Try again shortly.")
        connection_times.append(now)
        if len(sockets) >= MAX_CONNECTIONS:
            raise web.HTTPServiceUnavailable(text="Host is full.")
        # Same-origin hosting is preferred. Standalone file clients have a null origin.
        origin = request.headers.get("Origin")
        if origin not in (None, "null", f"http://{request.host}", f"https://{request.host}"):
            raise web.HTTPForbidden(text="Open the game from the host URL or local HTML file.")
        ws = web.WebSocketResponse(max_msg_size=16384, heartbeat=15, autoping=True, compress=False, timeout=2)
        await ws.prepare(request)
        sockets.add(ws)
        room = None
        player = None
        writer = None
        window = time.monotonic()
        messages = 0
        try:
            # A client must identify its room promptly; no anonymous connections linger.
            first = await asyncio.wait_for(ws.receive(), 10)
            if first.type != WSMsgType.TEXT:
                return ws
            try:
                data = json.loads(first.data)
                if not isinstance(data, dict) or data.get("v") != PROTOCOL:
                    raise ValueError("Incompatible client version. Use v0.57.1.")
                kind = data.get("type")
                name = player_name(data.get("name"))
                color = data.get("color", "red")
                if not isinstance(color, str) or color not in PLAYER_COLORS:
                    color = "red"
                if kind == "create":
                    if len(rooms) >= MAX_ROOMS:
                        raise ValueError("Host has too many rooms.")
                    mapkey = data.get("map")
                    if mapkey not in MAPS:
                        raise ValueError("Unknown map.")
                    code = new_code()
                    room = {"code": code, "map": mapkey, "players": {}, "revision": 0, "sent_revision": -1, "last_send": 0, "combat_lock": asyncio.Lock(), "host":None,"epoch":0,"settings":validate_settings(data.get("settings",RULE_DEFAULTS))}
                    powerups.init(room)
                    if mapkey=="skyscraper":room["sky"]=sky_rules.initial()
                    rooms[code] = room
                elif kind == "join":
                    code = str(data.get("room", "")).strip().upper()
                    room = rooms.get(code)
                    if room is None:
                        raise ValueError("Room not found. Check the code and server.")
                else:
                    raise ValueError("Create or join a room first.")
                if len(room["players"]) >= MAX_PLAYERS:
                    raise ValueError("Room is full (8 players).")
                used = {p["slot"] for p in room["players"].values()}
                slot = next(i for i in range(MAX_PLAYERS) if i not in used)
                x, y, z, yaw = choose_spawn(room)
                ident = secrets.token_hex(6)
                initial = {"id": ident, "name": name, "x": x, "y": y, "z": z, "yaw": yaw, "pitch": 0,
                           "weapon": 0, "walk": 0, "aim": 0, "guard": 0, "move": "", "phase": 0, "shots": 0,
                           "ready": False, "t": server_time(), "life": 1, "crouched": False, "color": color, "reload": 0, "swap": 0}
                player = {"ws": ws, "state": initial, "slot": slot, "last_spawn": (x,y,z,yaw), "entered": False, "seq": -1, "last": time.monotonic(), "outbox": asyncio.Queue(maxsize=1), "compact": data.get("compact") is True, "p2p": data.get("p2p") is True, "signal_times": [], "combat": combat.new_combat(), "attack_seq": -1, "grenades_pending": {}}
                room["players"][ident] = player
                if room["host"] is None:room["host"]=ident
                room["revision"] += 1
                await send(ws, {"type": "welcome", "v": PROTOCOL, "room": room["code"], "id": ident,
                                "map": room["map"], "host":room["host"],"epoch":room["epoch"],"settings":room["settings"],"sky": room.get("sky"), "spawn": [x, y, z, yaw], "spawnPoints": MAPS[room["map"]]["spawns"], "players": snapshot(room), "t": server_time(), "rtcPeers": rtc_peers(room), "combat": combat.roster(room),"pickups":powerups.public(room),"charges":list(room["laser_charges"].values()),"utilityZones":[{"id":v["weapon"],"p":v["zone"],"gid":gid,"owner":p["state"]["id"],"age":now-v["ignited"]} for p in room["players"].values() for gid,v in p.get("projectiles_pending",{}).items() if v["weapon"] in (16,17) and v["zone"] is not None and now-v["ignited"]<10.5],"arsenalZones":[{"id":v["weapon"],"p":v["zone"],"gid":gid,"owner":p["state"]["id"],"age":now-v["ignited"]} for p in room["players"].values() for gid,v in p.get("projectiles_pending",{}).items() if v["weapon"] in (19,26) and v["zone"] is not None and now-v["ignited"]<(35 if v["weapon"]==26 else 7)]})
                writer = asyncio.create_task(snapshot_writer(ws, player["outbox"]))
            except (ValueError, TypeError, KeyError, StopIteration, RecursionError) as exc:
                await send(ws, {"type": "error", "message": str(exc)[:160]})
                return ws

            async for msg in ws:
                if msg.type != WSMsgType.TEXT:
                    if msg.type in (WSMsgType.ERROR, WSMsgType.CLOSE, WSMsgType.CLOSED):
                        break
                    continue
                now = time.monotonic()
                if now - window >= 1:
                    window, messages = now, 0
                messages += 1
                if messages > 120:
                    await ws.close(code=1008, message=b"Message rate exceeded")
                    break
                try:
                    d = json.loads(msg.data)
                    if not isinstance(d, dict):
                        continue
                    if d.get("type") == "ping":
                        stamp = number(d.get("stamp"), 0, 10**15)
                        await send(ws, {"type": "pong", "stamp": stamp})
                        continue
                    if d.get("epoch",0)!=room["epoch"]:continue
                    if d.get("type") == "configure":
                        async with room["combat_lock"]:
                            try:event=configure_room(room,player,d,now)
                            except ValueError as exc:
                                await send(ws,{"type":"configError","message":str(exc)});continue
                            await room_event(room,event)
                        continue
                    if d.get("type") == "signal":
                        # Only consenting members of the same private room can exchange SDP.
                        target = d.get("to")
                        desc = d.get("description")
                        if not player["p2p"] or not isinstance(target, str) or target == player["state"]["id"]:
                            continue
                        recipient = room["players"].get(target)
                        if not recipient or not recipient["p2p"] or not isinstance(desc, dict):
                            continue
                        kind, sdp = desc.get("type"), desc.get("sdp")
                        if kind not in ("offer", "answer") or not isinstance(sdp, str) or not 1 <= len(sdp) <= 12000:
                            continue
                        if (kind == "offer") != (player["state"]["id"] < target):
                            continue
                        recent = player["signal_times"]
                        recent[:] = [t for t in recent if now - t < 10]
                        if len(recent) >= 16:
                            continue
                        recent.append(now)
                        await send(recipient["ws"], {"type": "signal", "from": player["state"]["id"], "description": {"type": kind, "sdp": sdp}})
                        continue
                    if d.get("type") == "scope":
                        event= combat.set_scope(player,d,now)
                        if event is not None:await send(ws,event)
                        continue
                    if d.get("type") == "laser":
                        async with room["combat_lock"]:
                            event=powerups.start(room,player,d,now)
                            if event:await room_event(room,event)
                        continue
                    if d.get("type") == "skyPush":
                        async with room["combat_lock"]:
                            if sky_props_rules.push(room,player,d,now*1000):await room_event(room,sky_rules.event(room))
                        continue
                    if d.get("type") == "skyInteract":
                        event=sky_rules.interact(room,player,d,now*1000)
                        if event:await room_event(room,event)
                        continue
                    if d.get("type") == "attack":
                        async with room["combat_lock"]:
                            event = combat.resolve(room, player, d, now) if player["state"]["id"] not in room["laser_charges"] or d.get("kind") in ("explode","rocket","bolt","ignite","burn","utility","heal","gas","oil","oilBurn","saw","mine","mineBlast","shock") else None
                            if event is not None:
                                await room_event(room, event)
                                sky=sky_rules.attack(room,d,event,now*1000)
                                if sky:await room_event(room,sky)
                        continue
                    if d.get("type") != "state":
                        continue
                    seq = d.get("seq")
                    if type(seq) is not int or not player["seq"] < seq <= 2**53-1:
                        continue
                    if d.get("life") != player["combat"]["life"] or player["combat"]["hp"]<=0:
                        continue
                    xmin, xmax, zmin, zmax, ymax = MAPS[room["map"]]["bounds"]
                    x = number(d.get("x"), xmin, xmax)
                    y = number(d.get("y"), -5 if room["map"]=="skyscraper" else 1.55, ymax)
                    z = number(d.get("z"), zmin, zmax)
                    yaw = number(d.get("yaw"), -math.pi*2, math.pi*2)
                    pitch = number(d.get("pitch"), -1.45, 1.45)
                    weapon = d.get("weapon")
                    if type(weapon) is not int or not 0 <= weapon <= 27:
                        continue
                    walk = number(d.get("walk"), 0, 1)
                    aim = number(d.get("aim"), 0, 1)
                    guard = number(d.get("guard"), 0, 1)
                    phase = number(d.get("phase"), 0, 1)
                    move = d.get("move", "")
                    if move not in MOVE_NAMES:
                        continue
                    shots = d.get("shots")
                    if type(shots) is not int or not 0 <= shots <= 2**53-1:
                        continue
                    crouched = d.get("crouched", False)
                    reload_progress = number(d.get("reload", 0), 0, 1)
                    swap_progress = number(d.get("swap", 0), 0, 1)
                    if type(d.get("ready")) is not bool or type(crouched) is not bool:
                        continue
                    # Room membership, identity, map, and spawn are server-owned.
                    # Movement is intentionally client-predicted/validated, not anti-cheat authoritative yet.
                    old = player["state"]
                    elapsed = min(1.5, max(0.05, now - player["last"]))
                    if player["state"]["id"] in room["laser_charges"]:x,z=old["x"],old["z"]
                    if math.hypot(x-old["x"], z-old["z"]) > (30.0 if now<player["combat"].get("knock_until",0)+.2 else 18.0 if now<player["combat"]["speed_until"]+.2 or now<player["combat"].get("lunge_until",0) else 9.0)*elapsed + 0.85:
                        continue
                    player["seq"] = seq
                    player["last"] = now
                    if weapon!=7:player["combat"]["scope_start"]=None
                    if weapon!=8:player["combat"]["mini_start"]=player["combat"]["mini_last"]=None
                    old.update(x=x, y=y, z=z, yaw=yaw, pitch=pitch, weapon=weapon, walk=walk, aim=aim,
                               guard=guard, move=move, phase=phase, shots=shots, ready=d["ready"], t=server_time(), crouched=crouched, reload=reload_progress, swap=swap_progress)
                    room["revision"] += 1
                    hazard=sky_rules.hazard(room,player,now)
                    if hazard:await room_event(room,hazard)
                    if d["ready"] and not player["entered"]:
                        player["entered"] = True
                        player["combat"]["protected_until"] = now + combat.SPAWN_PROTECTION
                        await room_event(room, {"type":"protection", "body":combat.public(player)})
                except (ValueError, TypeError, OverflowError, RecursionError):
                    continue
        except (asyncio.TimeoutError, ConnectionError):
            pass
        finally:
            if room is not None and player is not None:
                room["players"].pop(player["state"]["id"], None)
                if room["host"]==player["state"]["id"]:room["host"]=next(iter(room["players"]),None)
                room["revision"] += 1
            if room is not None and not room["players"]:
                rooms.pop(room["code"], None)
            sockets.discard(ws)
            if writer is not None:
                writer.cancel()
                await asyncio.gather(writer, return_exceptions=True)
            await ws.close()
        return ws

    async def broadcast():
        loop = asyncio.get_running_loop()
        deadline = loop.time()
        while True:
            deadline += TICK
            await asyncio.sleep(max(0, deadline - loop.time()))
            if loop.time() - deadline > TICK:
                deadline = loop.time()  # skip missed ticks, don't send a burst
            stamp = server_time()
            for room in list(rooms.values()):
                now = time.monotonic()
                for p in list(room["players"].values()):
                    c=p["combat"]
                    if c["hp"]<=0 and now>=c["dead_until"]:
                        x,y,z,yaw=choose_spawn(room,p)
                        p["last_spawn"]=(x,y,z,yaw)
                        p["combat"]=combat.new_combat(c["life"]+1,c["kills"],c["deaths"])
                        p["combat"]["protected_until"]=now+combat.SPAWN_PROTECTION
                        p["state"].update(x=x,y=y,z=z,yaw=yaw,pitch=0,walk=0,aim=0,guard=0,move="",phase=0,crouched=False,reload=0,swap=0,life=c["life"]+1,t=server_time())
                        p["last"]=now;p["attack_deadline"]=now;room["revision"]+=1
                        await room_event(room,{"type":"respawn","body":combat.public(p),"spawn":[x,y,z,yaw]})
                    p["grenades_pending"]={gid:v for gid,v in p["grenades_pending"].items() if now-v[0]<7}
                    p["projectiles_pending"]={gid:v for gid,v in p.get("projectiles_pending",{}).items() if now-v["time"]<45}
                async with room["combat_lock"]:
                    for event in powerups.tick(room,now):await room_event(room,event)
                    for event in combat.tick_arsenal(room,now):await room_event(room,event)
                # No identical room snapshots at 50Hz when everyone is idle.
                if room["revision"] == room["sent_revision"] and stamp - room["last_send"] < 150:
                    continue
                room["sent_revision"] = room["revision"]
                room["last_send"] = stamp
                players = snapshot(room)
                payloads = {}
                for p in list(room["players"].values()):
                    compact = p["compact"]
                    if compact not in payloads:
                        data = {"type": "snapshot", "epoch":room["epoch"],"host":room["host"],"t": stamp, "players": packed_snapshot(players) if compact else players, "rtcPeers": rtc_peers(room)}
                        if compact:
                            data["compact"] = 1
                        payloads[compact] = encode(data)
                    queue = p["outbox"]
                    if queue.full():
                        queue.get_nowait()  # retain only the most recent snapshot
                    queue.put_nowait(payloads[compact])

    async def lifecycle(app):
        task = asyncio.create_task(broadcast())
        yield
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        await asyncio.gather(*(ws.close(code=1001, message=b"Server shutting down") for ws in list(sockets)), return_exceptions=True)

    app.router.add_get("/", index)
    app.router.add_get("/Release_Fire_3D_v0.57.1.html", index)
    app.router.add_get("/Release_Fire_3D_v0.57.html", index)
    app.router.add_get("/Release_Fire_3D_v0.28.html", index)
    app.router.add_get("/Release_Fire_3D_v0.27.html", index)
    app.router.add_get("/Release_Fire_3D_v0.26.html", index)
    app.router.add_get("/Release_Fire_3D_v0.25.html", index)
    app.router.add_get("/Release_Fire_3D_v0.24.html", index)
    app.router.add_get("/Release_Fire_3D_v0.23.html", index)
    app.router.add_get("/Release_Fire_3D_v0.22.html", index)
    app.router.add_get("/Release_Fire_3D_v0.21.html", index)
    app.router.add_get("/Release_Fire_3D_v0.20.html", index)
    app.router.add_get("/Release_Fire_3D_v0.19.html", index)
    app.router.add_get("/Release_Fire_3D_v0.18.html", index)
    app.router.add_get("/Release_Fire_3D_v0.17.html", index)
    app.router.add_get("/Release_Fire_3D_v0.16.html", index)
    app.router.add_get("/Release_Fire_3D_v0.15.html", index)
    app.router.add_get("/Release_Fire_3D_v0.14.html", index)
    app.router.add_get("/Release_Fire_3D_v0.13.html", index)
    app.router.add_get("/Release_Fire_3D_v0.12.html", index)
    app.router.add_get("/Release_Fire_3D_v0.11.html", index)
    app.router.add_get("/Release_Fire_3D_v0.10.html", index)
    app.router.add_get("/Release_Fire_3D_v0.9.html", index) # old bookmark
    app.router.add_get("/health", health)
    app.router.add_get("/ws", websocket)
    app.cleanup_ctx.append(lifecycle)
    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Host Release Fire 3D v0.57.1 private movement test rooms.")
    parser.add_argument("--host", default="0.0.0.0", help="Use 127.0.0.1 for this computer only.")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8765")))
    args = parser.parse_args()
    if not HTML.is_file():
        parser.error(f"Keep {HTML.name} next to server.py.")
    print(f"Listening on {args.host}:{args.port}. Share the hosted game URL and room code.")
    print("Private-room combat prototype. Server-owned damage and scores, client hit detection, no authoritative anti-cheat.")
    web.run_app(make_app(), host=args.host, port=args.port, print=None)
