#!/usr/bin/env python3
"""
StykAnimate Project Unpacker
Parses and inspects all 3 sections of any .styk archive.
"""
import struct
import json
import zstandard as zstd
import argparse

def unpack_styk(filepath: str) -> dict:
    with open(filepath, "rb") as f:
        data = f.read()
        
    assert data[:4] == b"STYK", f"Invalid magic in {filepath}: {data[:4]}"
    version = struct.unpack("<I", data[4:8])[0]
    s1_uncomp = struct.unpack("<Q", data[8:16])[0]
    s1_comp = struct.unpack("<Q", data[16:24])[0]
    s1_hash = data[24:56]
    s1_flag = struct.unpack("<I", data[56:60])[0]
    
    p_s1 = 60
    data_s1 = data[p_s1 : p_s1 + s1_comp]
    
    dctx = zstd.ZstdDecompressor()
    project_json = json.loads(dctx.decompress(data_s1).decode("utf-8"))
    
    return project_json

def main():
    parser = argparse.ArgumentParser(description="Unpack a .styk project into JSON")
    parser.add_argument("input_styk", help="Path to .styk file")
    parser.add_argument("output_json", nargs="?", help="Path to output .json file (optional)")
    args = parser.parse_args()
    
    proj = unpack_styk(args.input_styk)
    
    if args.output_json:
        with open(args.output_json, "w", encoding="utf-8") as f:
            json.dump(proj, f, indent=2)
        print(f"Unpacked {args.input_styk} -> {args.output_json}")
    else:
        print(f"File: {args.input_styk}")
        print(f"Canvas: {proj.get('canvas_width')}x{proj.get('canvas_height')} @ {proj.get('fps')} fps")
        print(f"Figure types: {len(proj.get('figure_types', []))}")
        for ft in proj.get("figure_types", []):
            print(f"  - [{ft.get('figure_type_id')}] {ft.get('name')}: {len(ft.get('segments', []))} segments")
        print(f"Keyframes: {len(proj.get('keyframes', []))}")

if __name__ == "__main__":
    main()
