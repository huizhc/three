# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Snail Mail (Sandlot Games, 2004): a matching decompilation of the Windows
gameplay executable plus a playable WebAssembly port. `decomp/` is the recovered
C++ source, written so that VC6 compiles it into byte-identical machine code.
`port/` compiles that same source for wasm and replaces only the platform layer
(Direct3D 8 and BASS are emulated), so the game logic is the original's own.

The repo is evidence-first. Matching decompilation against
`artifacts/bin/SnailMail_unwrapped.exe` is the primary work surface; runtime
captures fill specific evidence gaps. The port compiles the recovered source as
it is, and its platform glue stays small enough to audit directly. When the port
diverges from the original, fix the recovered source, not the glue.

## Conventions

- Conventional commits for git and PR titles. Keep unrelated dirty work.
- Everything Python runs through `uv` (`uv run`, `uv run pytest`, `uv add`).
- `gh`: write PR bodies to a file and use `gh pr create/edit --body-file`;
  merge with `gh pr merge --squash`.
- No fakematching: no inline asm, dummy externs, flag shopping, or byte-shaped
  source that does not read like plausible original code. A 100% scratch with a
  clean masked-operand audit is the strongest behavioral reference.
- Keep partials visible: record residual diffs and hypotheses in each scratch's
  `NOTES.md`, not a parallel TODO.
- `tools/match/STATUS.md` is the sole aggregate matching board and is generated
  (`uv run snail match status --write ...`); never hand-edit it.
- Prefer generated status and primary evidence over narrative docs. When exports,
  analyzer state, or STATUS.md contradict older prose, update the stale prose.
- Match VC6 source to the unit `decomp/layout.json` assigns; verify with
  `uv run snail decomp layout`.
- Docs live under `docs/` and are built with `zensical`.

## Setup

```sh
uv sync --frozen
uv run tools/match/fetch_target.py   # downloads + SHA-256 verifies the target
```

The matching harness also needs `wibo` and the decomp.me MSVC bundles (see
`tools/match/README.md`). Asset/port work needs `SnailMail.dat` in
`artifacts/bin/`; Ultimate needs `SnailMailExtras.dat`
(`uv run snail port extras`). A new git worktree starts empty of these untracked
inputs — run `tools/link_worktree.sh` inside it to link them.

## Common Commands

```sh
# Tests
uv run pytest
uv run pytest -q -m "not local_artifacts"        # skip integration tests
uv run pytest tests/test_match.py::test_name      # single test
uv run ruff check .
uv run ty

# Matching workflow
uv run snail match status --write tools/match/STATUS.md --check -j 8
tools/match/match.sh tools/match/scratches/<function>
tools/match/match.sh tools/match/scratches/<function> --full
uv run snail match diff tools/match/scratches/<function>/build/scratch.obj <function> --regions
uv run snail match dump tools/match/scratches/<function>/build/scratch.obj <function> --side target

# Port build / play
uv run snail port link && uv run snail port data
cd port && zig build && cd ..
uv run snail port serve

# Docs
zensical serve

# Archive / trace helpers
uv run snail inspect
uv run snail archive extract --output artifacts/extracted/SnailMail.dat
uv run snail format artifacts/extracted/SnailMail.dat/LEVELS/TUTORIAL.TXT
uv run snail trace summary /path/to/snailmail-trace.ndjson
```

## Architecture

Four parallel work streams:

- **`decomp/`** — the recovered source of truth, one file per function in
  link-order units (`decomp/layout.json`, `decomp/README.md`). Builders and
  structs live under `decomp/game/` and `decomp/engine/`; shared headers in
  `decomp/include/`.
- **`port/`** — the wasm/native port (`build.zig`, `shell/`, `patches/`,
  `compat/`, `native/`). Profiles: **Original** (2004 PC, tick-exact against the
  original) and **Ultimate** (Android content/rules, checked against the Android
  release). Oracles: replay, lockstep, Android trace, screenshots — see
  `docs/port/README.md`.
- **`tools/`** — the matching harness (`tools/match/`), analyzer/export tools
  (`ida/`, `binja/`, `ghidra/`, `frida/`), CLI helpers, and demos such as
  `tools/threejs-loops/`.
- **`analysis/`** — generated decompile exports, symbol manifests, ownership
  findings, progress data. **`docs/`** — original formats (`docs/original/`),
  port notes (`docs/port/`), RE findings (`docs/re/`).

Key symbol/type sources: `analysis/symbols/gameplay-functions.json` (names) and
`analysis/symbols/gameplay-references.json` (globals/constants). Decompile
exports: `analysis/decompile/binja/functions/*.c`.

---

## 赛道资料 (Track Materials)

The track system has two layers: **path templates** (generated geometry for
special track pieces) and the **track runtime** (cells, tiles, collision, and
render passes built from authored `SEGMENTS/*.TXT` maps). Full notes live in
`docs/re/path-templates.md`, `docs/re/path-system.md`,
`docs/re/track-runtime.md`, and `docs/re/track-quad-tables.md`.

### Path templates

`Path=<name>` in `SEGMENTS/*.TXT` does **not** load a file. It resolves through
a hardcoded name table at `0x4a3d6c` (51 names, indices 0–50; Windows reserves
63 slots to `0x4a3e68`, tail slots zeroed). `find_segment_path_index_by_name` /
`cRPathManager::NameCode` returns the index, which `load_segment_definitions`
stores on the parsed row at `+0x8bc`. `populate_runtime_track_cells_from_segments`
then indexes the embedded **path-template pair bank** at
`cRSubGame + 0xff2914` (== `GameRoot + 0x1066f2c`) by `path_index * 0x150`.

Bank shape (exact):

- one `AttachmentPathTemplate` = `0xa8` bytes; one pair = `0x150` bytes
- `63 * 0x150 = 0x52b0`, ending exactly at the embedded `BarrierActor`
- public pairs `0..50` = the name table; pairs `51..62` are 12 auxiliary
  transition-mesh owners for public families `0..7`, `25..27`, `41`
- each pair holds a primary (record `+0xa8`-offset 0) and secondary record;
  primary/secondary is safer than imposing a universal left/right meaning
- constructors allocate samples/strip meshes at `set_tracked_allocation_mark`;
  the bank is runtime lifetime, freed only at shutdown

The three.js demo (`tools/threejs-loops/`) ports one constructor family exactly;
use it to sanity-check sample counts, radius, and strip topology.

### Special track families (name table)

| Index | Name | Constructor | Notes |
|---:|---|---|---|
| 0–5 | `LOOPTHELOOP`, `2`, `4`, `T2`, `T3`, `T4` | `sub_41b0f0` | vertical loop + wiggle |
| 6 | `LOOPTHELOOPW` | `sub_41bb40` | wide variant, separate builder |
| 7 | `LOOPBOW` | `sub_42ba80` | |
| 8–13 | `HILL`, `HILL4C`, `HILL4`, `VALLEY`, `VALLEY4C`, `VALLEY4` | `sub_42d570` | |
| 14 | `SBEND` | `sub_42df00` | |
| 15 | `CAGE2` | `sub_42e720` | |
| 16/18 | `HUMP`, `HUMPSMALL` | `sub_41d030` | |
| 17/19 | `DUMP`, `DUMPSMALL` | `sub_41da30` | |
| 20 | `DIP` | `sub_41e440` | |
| 21 | `SCREW` | `sub_41eda0` | |
| 22/23 | `SLALOM`, `SLALOMBIG` | `sub_41f760`, `sub_4221f0` | structural twins (kind + amplitude differ) |
| 24 | `WORM` | `sub_420170` | |
| 25–27 | `LOOPOUT`, `LOOPOUT3`, `LOOPOUTBIG` | `sub_41c5f0` | |
| 28 | `SWEEP` | `sub_422c00` | |
| 29 | `SNAKE` | `sub_423580` | |
| 30 | `WARP` | none | authored placeholder; generically initialized, **not built** in Windows |
| 31 | `SUPERTRAMP` | `sub_423f10` | both halves built explicitly |
| 32 | `SLALOMDOUBLE` | `sub_425050` | |
| 33–35 | `P0`, `P1`, `P2` | `sub_425a40` | |
| 36 | `START` | `sub_426400` | both halves built explicitly |
| 37/38 | `TURNOVER`, `TURNOVERDOUBLE` | `sub_426cb0`, `sub_427640` | |
| 39 | `TURNUNDER` | `sub_427fe0` | |
| 40 | `WIBBLE` | `sub_4289a0` | |
| 41 | `INVERT` | `sub_429250` | |
| 42 | `HALFPIPE` | `initialize_halfpipe_path_template_pair` (`0x429b20`) | runtime kind 42, 66 samples, nonlinear follow branch |
| 43/44 | `TWISTERA`, `TWISTERB` | `sub_42a540` | |
| 45/46 | `TWISTER2A`, `TWISTER2B` | `sub_42af30` | |
| 47–50 | `TOAD0`, `TOAD1`, `TOADPAIR0`, `TOADPAIR1` | `sub_42cbf0` | |

Android adds `HALFPOLE` and splits slots differently (`HALFPIPE`=57,
`HALFPOLE`=58, `WARP`=37). `calc_path_length_z` (`0x42c600`) is the shared
post-constructor length/mesh finalizer. `mirror_path` (`0x421dc0`) copies a
record and mirrors X; the 12 aux pairs install their meshes onto flagged entry
cells during follow (swap at sample `(3*segment_count)/7`, restore at
`segment_count-1`).

### LOOPTHELOOP geometry (ported reference)

Builder: `decomp/game/Path/initialize_looptheloop_path_template_pair.cpp`;
helpers `decomp/include/path_helpers.h`; trig in `decomp/engine/RMaths/`.
Parameters from `initialize_game_assets_and_world.cpp`:

| Slot | Name | curve_source | width |
|---:|---|---:|---:|
| 0 | `LOOPTHELOOP` | 6.0 | 3 |
| 1 | `LOOPTHELOOP2` | 6.0 | 2 |
| 2 | `LOOPTHELOOP4` | 8.0 | 4 |
| 3 | `LOOPTHELOOPT2` | 3.0 | 2 |
| 4 | `LOOPTHELOOPT3` | 3.0 | 3 |
| 5 | `LOOPTHELOOPT4` | 3.0 | 4 |

Derived: `curve_count = (int)(curve_source*6.2831855f)`; `segment_count =
curve_count+14`; `radius = curve_count*(1/2π)`; `loop_wiggle = width==4 ? 0.3 : 0`.
Seven lead-in samples (`x = width*0.5-4 - i*0.14285715*wiggle`, z=0..6), a circle
in y-z at drifting center_x (`y=R-cosθ*R`, `z=sinθ*R+7`), seven departure samples
(`x = (1-i*0.16666667)*wiggle + 4-width*0.5`, z=7..13). `up=(0,R-posY,7-posZ)`
normalized; `right=+x`; `forward=cross(right,up)`. Strip mesh: `(width+1)`
columns, two oppositely wound quads per cell, 1/8 UV tiles, last row extrapolated
by `(0,0,1)`. Each slot also gets `Mirror()` and a `build_track_fringe_mesh`
fringe; textures are `Objects/World00/Slide0.tga`, `Back.tga`,
`Objects/Path/VeryDark.tga`, fringe `Objects/Universe/Fringe.tga`.

`Sin`/`Cos` are table lookups: 0x2000 entries, `index = int(angle*0.159154937f
*8192) & 0x1fff`; under SNAIL_PORT `RMathInit` fills the table with a `double`
angle (`index*0.00012207031f*2π`).

**`tools/threejs-loops/`** is a self-contained exact JS port of this family
(no game assets/build needed): `path.js` (builder + RMath trig + `pointAt`
arc-length sampler), `main.js` (three.js scene, strip mesh, moving ball),
`index.html`, `check.mjs` (Node geometry assertions). Run:
`python3 -m http.server -d tools/threejs-loops 8000`, open
`http://127.0.0.1:8000/?variant=LOOPTHELOOP4`; verify with
`node tools/threejs-loops/check.mjs`. Approximations: colors stand in for the
textures; secondary bank, `Mirror()`, and fringe meshes are omitted.

### Track runtime

Authored `SEGMENTS/*.TXT` grids become a normalized runtime via
`rebuild_track_runtime_from_segments` (`0x437de0`) / `build_subgame_level`. Each
runtime cell carries a `SubLocTileId` byte at `+0x3c` (byte typedef; named
values in `SubLocTileIdValue` because VC6 enums are 4 bytes). Tile families:

- `0x00` empty, `0x01` floor dot; ramps `0x02..0x0d`; `0x0e` wall/pillar
  (fires SubLazer); slide/floor glyphs `0x0f..0x15`; `0x16` trampoline;
  health/speed/jetpack `0x17..0x19`; `0x1c` universe hole; `0x1d/0x1e`
  lowercase/uppercase path entries; `0x1f` width-only; `0x20..0x23` hash/garbage/
  salt/ring markers.

Movement samples floor height from the **runtime tile id**, not the raw glyph
(`sample_track_floor_height_at_position`, `0x43d4d0`). Render uses cache buckets
`Floor`, `Slide`, `Warn`, `Ramp`, `Fringe` and four post-build quad passes
(select edge variants, harmonize center lane, merge runs, promote to fringe) in
`docs/re/track-quad-tables.md`. Game-wide render flags and cell quantization live
in `docs/re/track-runtime.md`.

When touching path geometry, prefer the exact constructor source under `decomp/`
and cross-check sample counts against render/follow expectations. When touching
track gameplay or rendering, work from runtime tile ids and the recovered helper
predicates (floor-cache / ramp / slide / open-neighbor families) rather than
raw authored glyphs.
