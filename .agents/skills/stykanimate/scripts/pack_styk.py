#!/usr/bin/env python3
"""
StykAnimate Project Packer
Encodes project JSON into a 100% compliant multi-section .styk binary archive.
"""
import struct
import hashlib
import json
import zstandard as zstd
import argparse
import sys

def pack_styk(project_dict: dict, s2_data: bytes = b"", s3_data: bytes = b"") -> bytes:
    cctx = zstd.ZstdCompressor(level=3)
    
    s1_uncompressed = json.dumps(project_dict, separators=(",", ":")).encode("utf-8")
    s1_comp = cctx.compress(s1_uncompressed)
    s1_hash = hashlib.sha256(s1_uncompressed).digest()
    
    s2_comp = cctx.compress(s2_data)
    s2_hash = hashlib.sha256(s2_data).digest()
    
    s3_comp = cctx.compress(s3_data)
    s3_hash = hashlib.sha256(s3_data).digest()
    
    buf = bytearray()
    
    # Section 1 Header (60 bytes)
    buf += b"STYK"
    buf += struct.pack("<I", 514)  # version 0x0202
    buf += struct.pack("<Q", len(s1_uncompressed))
    buf += struct.pack("<Q", len(s1_comp))
    buf += s1_hash
    buf += struct.pack("<I", 2)
    buf += s1_comp
    
    # Section 2 Header (64 bytes)
    buf += struct.pack("<Q", 0x201)
    buf += struct.pack("<Q", len(s2_data))
    buf += struct.pack("<Q", len(s2_comp))
    buf += s2_hash
    buf += struct.pack("<Q", 0)
    
    # Section 3 Header (64 bytes)
    buf += struct.pack("<Q", 0x202)
    buf += struct.pack("<Q", len(s3_data))
    buf += struct.pack("<Q", len(s3_comp))
    buf += s3_hash
    buf += struct.pack("<Q", 0)
    
    # Section Payloads
    buf += s2_comp
    buf += s3_comp
    
    return bytes(buf)

def main():
    parser = argparse.ArgumentParser(description="Pack a JSON file into a .styk project")
    parser.add_argument("input_json", help="Path to input JSON file")
    parser.add_argument("output_styk", help="Path to output .styk file")
    args = parser.parse_args()
    
    with open(args.input_json, "r", encoding="utf-8") as f:
        proj = json.load(f)
        
    packed = pack_styk(proj)
    with open(args.output_styk, "wb") as f:
        f.write(packed)
        
    print(f"Packed {args.input_json} -> {args.output_styk} ({len(packed)} bytes)")

if __name__ == "__main__":
    main()
