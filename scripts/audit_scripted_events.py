#!/usr/bin/env python3
"""Audit CaptureQuest scripted events against the tile collision grid and objects in pokemon.db.

Checks every manual and generated script JSON for:
  1. showActor missing sprite or spawning on blocked/missing tiles
  2. move steps (both temp showActor sprites AND existing map NPCs) walking onto blocked/missing tiles
  3. movePlayer steps walking onto blocked/missing tiles
  4. warp destinations targeting invalid/blocked tiles
  5. parallel blocks where actor and player step counts diverge
  6. multi-coordinate coord triggers sharing one turning movePlayer path
"""

import glob
import json
import os
import sqlite3
import sys

DB_PATH = os.path.join("public", "phaser", "pokemon.db")
SCRIPT_DIRS = [
    os.path.join("server", "scripted_events", "manual_scripts"),
    os.path.join("server", "scripted_events", "scripts"),
]

DELTAS = {
    "UP": (0, -1),
    "DOWN": (0, 1),
    "LEFT": (-1, 0),
    "RIGHT": (1, 0),
}

# Verified Game Boy pokered exceptions where a static collision_type==0 tile is
# legitimately traversed during a cutscene:
ALLOWED_TRAVERSAL_TILES = {
    ("BILLS_HOUSE", 1, 2),      # Bill spawns inside teleporter before stepping out to (1, 3)
    ("BILLS_HOUSE", 6, 2),      # Bill's Pokemon steps into the entry teleporter machine
    ("LANCES_ROOM", 6, 12),     # Entrance gate is open floor before EVENT_LANCES_ROOM_LOCK_DOOR
    ("VIRIDIAN_CITY", 22, -63), # Downward ledge hopped from (22, -64) to (22, -62)
}


def norm_step(step: str) -> str:
    s = step.strip().upper()
    if s.startswith("NPC_MOVEMENT_"):
        s = s[len("NPC_MOVEMENT_"):]
    return s


def load_db():
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    maps_by_name = {}
    maps_by_id = {}
    for mid, name, is_ow in cur.execute("SELECT id, name, is_overworld FROM maps"):
        maps_by_name[name.upper()] = (mid, bool(is_ow))
        maps_by_id[mid] = (name.upper(), bool(is_ow))

    local_grid = {}
    overworld_grid = {}
    for x, y, lx, ly, mid, is_ow, coll in cur.execute(
        "SELECT x, y, local_x, local_y, map_id, is_overworld, collision_type FROM tiles"
    ):
        local_grid[(mid, lx, ly)] = coll
        if is_ow:
            overworld_grid[(x, y)] = coll

    # Load existing map NPCs by map_id
    npcs_by_map = {}
    for oid, mid, otype, x, y, lx, ly, sprite, text, tclass in cur.execute(
        "SELECT id, map_id, object_type, x, y, local_x, local_y, sprite_name, text, trainer_class FROM objects WHERE object_type='npc' ORDER BY id"
    ):
        npcs_by_map.setdefault(mid, []).append({
            "id": oid,
            "x": x,
            "y": y,
            "lx": lx,
            "ly": ly,
            "sprite": (sprite or "").upper(),
            "text": (text or "").upper(),
            "trainer_class": (tclass or "").upper(),
        })

    return maps_by_name, maps_by_id, local_grid, overworld_grid, npcs_by_map


def resolve_map_npc(map_id, is_ow, actor, npcs_by_map):
    token = actor.strip().upper()
    for npc in npcs_by_map.get(map_id, []):
        if (
            npc["text"].endswith("_" + token)
            or npc["text"].endswith("_" + token + "1")
            or npc["trainer_class"] == token
            or npc["sprite"] == "SPRITE_" + token
            or (token == "RIVAL" and npc["sprite"] == "SPRITE_BLUE")
        ):
            return [npc["x"], npc["y"]] if is_ow else [npc["lx"], npc["ly"]]
    return None


def lookup_tile(map_id, is_ow, x, y, local_grid, overworld_grid):
    if is_ow:
        return overworld_grid.get((x, y))
    return local_grid.get((map_id, x, y))


def audit_script(path, maps_by_name, maps_by_id, local_grid, overworld_grid, npcs_by_map):
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)

    label = data.get("scriptLabel", os.path.basename(path))
    map_name = (data.get("mapName") or "").upper()
    map_info = maps_by_name.get(map_name)
    if not map_info:
        return []
    map_id, is_ow = map_info
    issues = []

    trigger = data.get("trigger") or {}
    coords = trigger.get("coordinates") or []
    actions = data.get("actions") or []

    # Check warp destination validity
    warp = data.get("warp")
    if isinstance(warp, dict):
        wmid = warp.get("mapId")
        wx, wy = warp.get("x"), warp.get("y")
        winfo = maps_by_id.get(wmid)
        if not winfo:
            issues.append(f"WARP INVALID MAP: mapId={wmid}")
        else:
            wname, wis_ow = winfo
            wcoll = lookup_tile(wmid, wis_ow, wx, wy, local_grid, overworld_grid)
            if wcoll is None or wcoll == 0:
                issues.append(f"WARP BLOCKED: {wname}[{wmid}] ({wx},{wy}) coll={wcoll}")

    def has_turning_move_player(act_list):
        for a in act_list:
            if a.get("type") == "movePlayer":
                moves = [norm_step(m) for m in (a.get("movements") or [])]
                if len(set(moves)) > 1:
                    return True
            if a.get("type") == "parallel" and has_turning_move_player(a.get("actions") or []):
                return True
        return False

    if trigger.get("type") == "coord" and len(coords) > 1 and has_turning_move_player(actions):
        issues.append(
            f"MULTI-COORD TURNING movePlayer: {len(coords)} trigger tiles share one turning movePlayer path "
            f"({[(c.get('x'), c.get('y')) for c in coords]})"
        )

    start_points = [(c.get("x"), c.get("y")) for c in coords] if coords else [(None, None)]

    for sx, sy in start_points:
        actor_pos = {}
        px, py = sx, sy

        def run_actions(act_list, prefix=""):
            nonlocal px, py
            for idx, a in enumerate(act_list):
                t = a.get("type")
                if t == "showActor":
                    actor = a.get("actor")
                    ax, ay = a.get("x"), a.get("y")
                    if not a.get("sprite"):
                        issues.append(f"SHOWACTOR MISSING SPRITE ({prefix}step {idx}): {actor}")
                    if actor is not None and isinstance(ax, int) and isinstance(ay, int):
                        actor_pos[actor] = [ax, ay]
                        coll = lookup_tile(map_id, is_ow, ax, ay, local_grid, overworld_grid)
                        if (coll is None or coll == 0) and (map_name, ax, ay) not in ALLOWED_TRAVERSAL_TILES:
                            issues.append(
                                f"SPAWN BLOCKED ({prefix}step {idx}): {actor} spawns at ({ax},{ay}) coll={coll}"
                            )
                elif t == "move":
                    actor = a.get("actor")
                    if actor and actor not in actor_pos:
                        resolved = resolve_map_npc(map_id, is_ow, actor, npcs_by_map)
                        if resolved is not None:
                            actor_pos[actor] = resolved
                        else:
                            issues.append(f"MOVE UNRESOLVED ACTOR ({prefix}step {idx}): {actor}")
                    if actor in actor_pos:
                        ax, ay = actor_pos[actor]
                        for si, raw in enumerate(a.get("movements") or []):
                            d = DELTAS.get(norm_step(raw))
                            if not d:
                                continue
                            ax += d[0]
                            ay += d[1]
                            coll = lookup_tile(map_id, is_ow, ax, ay, local_grid, overworld_grid)
                            if (coll is None or coll == 0) and (map_name, ax, ay) not in ALLOWED_TRAVERSAL_TILES:
                                issues.append(
                                    f"NPC BLOCKED ({prefix}step {idx}.{si}): {actor} walks onto ({ax},{ay}) coll={coll}"
                                )
                        actor_pos[actor] = [ax, ay]
                elif t == "movePlayer" and px is not None and py is not None:
                    for si, raw in enumerate(a.get("movements") or []):
                        d = DELTAS.get(norm_step(raw))
                        if not d:
                            continue
                        px += d[0]
                        py += d[1]
                        coll = lookup_tile(map_id, is_ow, px, py, local_grid, overworld_grid)
                        if (coll is None or coll == 0) and (map_name, px, py) not in ALLOWED_TRAVERSAL_TILES:
                            issues.append(
                                f"PLAYER BLOCKED (from ({sx},{sy}) {prefix}step {idx}.{si}): player walks onto ({px},{py}) coll={coll}"
                            )
                elif t == "parallel":
                    sub = a.get("actions") or []
                    counts = [
                        (sa.get("actor") or sa.get("type"), len(sa.get("movements") or []))
                        for sa in sub
                        if sa.get("type") in ("move", "movePlayer")
                    ]
                    if len(counts) >= 2 and len({c for _, c in counts}) > 1:
                        issues.append(
                            f"PARALLEL STEP MISMATCH ({prefix}step {idx}): {counts}"
                        )
                    run_actions(sub, prefix=f"{prefix}parallel[{idx}].")

        run_actions(actions)

    seen = set()
    unique = []
    for item in issues:
        if item not in seen:
            seen.add(item)
            unique.append(item)
    return [(label, map_name, path, unique)] if unique else []


def main():
    if not os.path.exists(DB_PATH):
        print(f"Database not found: {DB_PATH}", file=sys.stderr)
        return 1
    maps_by_name, maps_by_id, local_grid, overworld_grid, npcs_by_map = load_db()
    files = []
    for d in SCRIPT_DIRS:
        files.extend(sorted(glob.glob(os.path.join(d, "*.json"))))

    findings = []
    for path in files:
        findings.extend(audit_script(path, maps_by_name, maps_by_id, local_grid, overworld_grid, npcs_by_map))

    print(f"Audited {len(files)} scripted event files. Findings in {len(findings)} scripts:\n")
    for label, map_name, path, issues in findings:
        print(f"[{map_name}] {label} ({path})")
        for issue in issues:
            print(f"  - {issue}")
    return 1 if findings else 0


if __name__ == "__main__":
    raise SystemExit(main())
