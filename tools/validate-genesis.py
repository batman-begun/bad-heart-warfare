#!/usr/bin/env python3
"""Validate genesis structure and synthetic content fixture (not runtime/game validation)."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
project = json.loads((root / "PROJECT.json").read_text())
data = json.loads((root / "content/mvp.json").read_text())
assert project["schema"] == "upr/1"
assert set(project["roles"]) == {"intent", "context", "knowledge", "constraints", "state", "artifacts", "verification", "evolution"}
for path in [*project["roles"].values(), *project["software"].values()]:
    assert (root / path).is_file() and (root / path).stat().st_size > 0, path
for coll, count in [("enemies",24),("weapons",6),("supports",4)]:
    ids = [row["id"] for row in data[coll]]
    assert len(ids) == count and len(set(ids)) == count, coll
enemy_ids = {e["id"] for e in data["enemies"]}
assert [w["wave"] for w in data["waves"]] == list(range(1,11))
covered, total = set(), 0
for e in data["enemies"]:
    assert e["domain"] in {"ground","air","sea"}
    assert e["behavior"] in {"walker","vehicle","heavy","rush","flyby","carrier","vessel"}
    assert all(e[k] > 0 for k in ["hp","speed","damage","hitRadius","score"])
    assert (e["attackIntervalS"] == 0) == (e["behavior"] == "rush")
for w in data["weapons"]:
    assert 1 <= w["unlockWave"] <= 10
    assert all(w[k] > 0 for k in ["damage","shotsPerS","magazine","reloadS","heatPerShot","coolPerS","range"])
    assert set(w["validDomains"]) <= {"ground","air","sea"}
for s in data["supports"]:
    assert 1 <= s["unlockWave"] <= 10 and s["cooldownS"] > 0
for w in data["waves"]:
    count = 0
    for g in w["groups"]:
        assert g["enemyId"] in enemy_ids
        assert g["count"] > 0 and g["intervalS"] > 0 and g["startS"] >= 0
        assert g["startS"] + (g["count"]-1)*g["intervalS"] < w["maxDurationS"], g
        covered.add(g["enemyId"])
        count += g["count"]
    assert count <= data["arena"]["maxQueued"]
    total += count
assert covered == enemy_ids
assert data["arena"]["maxAir"] <= data["arena"]["maxActiveEnemies"]
assert data["defaults"]["selectedSupport"] in {s["id"] for s in data["supports"]}
print(f"PASS: {len(enemy_ids)} enemy IDs, {len(data['weapons'])} weapons, {len(data['supports'])} supports, {len(data['waves'])} waves, {total} scheduled spawns; all roster IDs covered; manifest role paths exist.")
