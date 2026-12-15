---
name: stykanimate
description: Complete specification, reverse-engineering guide, and programmatic generation toolkit for StykAnimate (.styk project archives and .stkz figure assets). Covers binary structures (headers, multi-section zstd/zlib containers, SHA-256 validation), skeletal topology, inverse kinematics (IK), dynamic camera controls, and Python automation pipelines.
---

# StykAnimate Automation & Reverse Engineering Skill

This skill provides comprehensive instructions, technical specifications, and executable Python scripts for programmatically generating, modifying, and converting **StykAnimate** projects (`.styk`) and stick figure assets (`.stkz`).

---

## 📌 Architecture Overview

StykAnimate is a modern, cross-platform 2D vector stick figure animation editor (open-source alternative to Pivot Animator and Stick Nodes). It operates 100% client-side (Electron / Browser WebAssembly).

There is **no remote REST API or MCP server**. All automation and pipeline integrations are performed via **direct binary file synthesis and reverse engineering**.

### Supported File Formats

| Extension | Format | Compression | Header Size | Description |
|---|---|---|---|---|
| **`.stkz`** | Figure / Asset | `zlib` (standard) | 56 bytes | Single stick figure model containing segments, joints, colors, and IK configuration. |
| **`.styk`** | Project Archive | `zstandard` (zstd) | Multi-section (60B + 128B) | Full animation project with timeline keyframes, multi-figure instances, camera tracks, and asset streams. |

---

## 🔬 Binary Specifications

### 1. Figure Asset (`.stkz`) Container

A `.stkz` file consists of a 56-byte binary header followed immediately by a single `zlib` compressed JSON payload:

```text
[0..4]   Magic: b'STKZ'
[4..8]   Format Version: uint32 little-endian (0x01010000 = 65793)
[8..16]  Uncompressed Size: uint64 little-endian
[16..24] Compressed Size: uint64 little-endian
[24..56] Content Hash: 32 bytes SHA-256 of uncompressed JSON
[56..]   Payload: zlib compressed UTF-8 JSON
```

### 2. Project Archive (`.styk`) Container

> [!CRITICAL]
> **Multi-Section Requirement:** A valid `.styk` file is NOT a single compressed stream. StykAnimate's parser requires a **3-section multi-stream container**. If Sections 2 and 3 are missing, StykAnimate throws:
> `"The StykAnimate file is truncated or has an invalid header."`

```text
+--------------------------------------------------------------------------+
| SECTION 1: Project Document & Timeline (Main JSON)                       |
|   [0..4]   Magic: b'STYK'                                                |
|   [4..8]   Version: uint32 little-endian (0x0202 = 514)                  |
|   [8..16]  Uncompressed Size: uint64 little-endian                       |
|   [16..24] Compressed Size: uint64 little-endian                         |
|   [24..56] SHA-256 Hash of Uncompressed JSON (32 bytes)                 |
|   [56..60] Compression Flag: uint32 little-endian (0x02 = Zstandard)     |
|   [60..60+C1] Section 1 Payload (zstd stream)                            |
+--------------------------------------------------------------------------+
| SECTION 2 HEADER: Library / Assets Buffer (64 bytes)                     |
|   [0..8]   Version / Type: uint64 little-endian (0x0201)                 |
|   [8..16]  Uncompressed Size: uint64 little-endian                       |
|   [16..24] Compressed Size: uint64 little-endian                         |
|   [24..56] SHA-256 Hash of Uncompressed Section 2 Data (32 bytes)        |
|   [56..64] Flags / Padding: uint64 little-endian (0x00)                  |
+--------------------------------------------------------------------------+
| SECTION 3 HEADER: Audio / Auxiliary Buffer (64 bytes)                    |
|   [0..8]   Version / Type: uint64 little-endian (0x0202)                 |
|   [8..16]  Uncompressed Size: uint64 little-endian                       |
|   [16..24] Compressed Size: uint64 little-endian                         |
|   [24..56] SHA-256 Hash of Uncompressed Section 3 Data (32 bytes)        |
|   [56..64] Flags / Padding: uint64 little-endian (0x00)                  |
+--------------------------------------------------------------------------+
| SECTION 2 PAYLOAD: Compressed Section 2 Data (C2 bytes, zstd stream)     |
+--------------------------------------------------------------------------+
| SECTION 3 PAYLOAD: Compressed Section 3 Data (C3 bytes, zstd stream)     |
+--------------------------------------------------------------------------+
```

When Sections 2 and 3 have no external binary assets:
- `uncompressed_len = 0`
- `compressed_payload = zstd.compress(b"")` (9 bytes: `\x28\xb5\x2f\xfd\x20\x00\x01\x00\x00`)
- `compressed_len = 9`
- `sha256 = hashlib.sha256(b"").digest()` (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`)

---

## 🦴 JSON Data Model

### Figure Types (`figure_types`)
Each entry represents an articulable stick figure:
- `figure_type_id`: Unique integer ID (e.g., `1`, `2`, `3`).
- `name`: Display name (e.g., `"Goku"`, `"Stickman"`).
- `segments`: List of 2D line and circle primitives:
  - `segment_id`: Index of the segment.
  - `parent_id`: Parent segment for forward kinematic chains (-1 or self for root).
  - `length`: Bone length.
  - `angle_rad`: Default angle in radians.
  - `thickness`: Stroke width in canvas pixels.
  - `color_rgb`: Integer or hex color representation.
  - `segment_kind`: `0` = Line, `1` = Circle/Joint, `2` = Polygon fill.

### Keyframes (`keyframes`)
Array of timeline states. StykAnimate automatically calculates in-betweens if `auto_easing: true`.
- `duration_raw`: Frame duration scalar.
- `camera`:
  - `is_default`: Boolean.
  - `x`: Camera offset X.
  - `y`: Camera offset Y.
  - `scale`: Zoom level (1.0 = normal, 1.5 = 150% punch-in).
  - `angle_rad`: Camera tilt/roll in radians.
- `objects`: List of active instances placed in this frame:
  - `unique_id`: Unique instance ID.
  - `figure_type_id`: Refers to the figure model in `figure_types`.
  - `root_x`, `root_y`: Canvas position of the root node.
  - `scale`: Instance scale scalar.
  - `angles`: Array of floats (radians) overriding `angle_rad` for **every segment** in the figure.

> [!IMPORTANT]
> **Absolute Angle Rule (Crucial for Animation):**
> In StykAnimate, `angles[i]` stores the **absolute world angle** (in radians) of each segment from its start joint.
> When animating a limb (e.g. rotating an arm by $\Delta\theta$), you **MUST rotate the entire descendant subtree** of that bone by $\Delta\theta$.
> If you only rotate a single segment index, the child segments (forearm, hands, muscles, clothing) will remain pointing in their old world directions, causing the limb to dislocate or distort!
> 
> Use the hierarchical rotator:
> ```python
> class RigHierarchy:
>     def __init__(self, segments, base_angles):
>         self.tree = {}
>         self.seg_idx = {s["segment_id"]: i for i, s in enumerate(segments)}
>         for s in segments:
>             self.tree.setdefault(s["parent_id"], []).append(s["segment_id"])
>             
>     def rotate_limb(self, angles, root_id, delta_rad):
>         def dfs(node_id):
>             if node_id in self.seg_idx:
>                 angles[self.seg_idx[node_id]] += delta_rad
>             for child in self.tree.get(node_id, []):
>                 dfs(child)
>         dfs(root_id)
> ```

---

## 🛠️ Python Automation Utilities

### 1. Generating a `.styk` Project from Python

```python
import struct
import hashlib
import json
import zstandard as zstd

def pack_styk(project_dict, s2_data=b"", s3_data=b"") -> bytes:
    """Pack Python dict into a valid 3-section StykAnimate .styk binary archive."""
    cctx = zstd.ZstdCompressor(level=3)
    
    # Section 1: Project JSON
    s1_uncompressed = json.dumps(project_dict, separators=(",", ":")).encode("utf-8")
    s1_comp = cctx.compress(s1_uncompressed)
    s1_hash = hashlib.sha256(s1_uncompressed).digest()
    
    # Section 2 & 3: Additional streams
    s2_comp = cctx.compress(s2_data)
    s2_hash = hashlib.sha256(s2_data).digest()
    s3_comp = cctx.compress(s3_data)
    s3_hash = hashlib.sha256(s3_data).digest()
    
    buf = bytearray()
    
    # S1 Header (60 bytes)
    buf += b"STYK"
    buf += struct.pack("<I", 514)  # version 0x0202
    buf += struct.pack("<Q", len(s1_uncompressed))
    buf += struct.pack("<Q", len(s1_comp))
    buf += s1_hash
    buf += struct.pack("<I", 2)    # compression flag (2 = zstd)
    buf += s1_comp
    
    # S2 Header (64 bytes)
    buf += struct.pack("<Q", 0x201)
    buf += struct.pack("<Q", len(s2_data))
    buf += struct.pack("<Q", len(s2_comp))
    buf += s2_hash
    buf += struct.pack("<Q", 0)
    
    # S3 Header (64 bytes)
    buf += struct.pack("<Q", 0x202)
    buf += struct.pack("<Q", len(s3_data))
    buf += struct.pack("<Q", len(s3_comp))
    buf += s3_hash
    buf += struct.pack("<Q", 0)
    
    # Payloads
    buf += s2_comp
    buf += s3_comp
    
    return bytes(buf)
```

### 2. Unpacking `.stkz` Figures

```python
import zlib
import json

def unpack_stkz(filepath: str) -> dict:
    """Extract figure JSON from a .stkz file."""
    with open(filepath, "rb") as f:
        data = f.read()
    assert data[:4] == b"STKZ", "Invalid .stkz header"
    # Payload starts at offset 56
    raw_json = zlib.decompress(data[56:])
    return json.loads(raw_json.decode("utf-8"))
```

---

## 🎬 Camera Animation & Shakes in Python

To create anime-style impact frames, camera shakes, or zoom-ins:

```python
import math

def apply_camera_action(kf: dict, frame_index: int, total_frames: int, is_impact: bool = False):
    t = frame_index / float(total_frames)
    
    if is_impact:
        # Camera shake on hit
        shake_x = (math.sin(frame_index * 2.5) * 15)
        shake_y = (math.cos(frame_index * 3.1) * 15)
        zoom = 1.35
    else:
        # Smooth cinematic tracking
        shake_x = math.sin(t * math.pi * 2) * 20
        shake_y = math.cos(t * math.pi * 4) * 10
        zoom = 1.0 + 0.25 * math.sin(t * math.pi * 2)
        
    kf["camera"] = {
        "is_default": False,
        "x": shake_x,
        "y": shake_y,
        "scale": round(zoom, 3),
        "angle_rad": 0.03 * math.sin(t * math.pi * 4)
    }
```

---

## 📂 Bundled Scripts in this Skill

- `scripts/pack_styk.py`: Full project builder and compressor.
- `scripts/unpack_styk.py`: Parser that inspects all 3 sections of any `.styk` file.
- `scripts/stkz_to_svg.py`: Exporter that converts `.stkz` skeletons into rendered vector SVGs.
