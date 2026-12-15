#!/usr/bin/env python3
"""
Convert StykAnimate / Stick Nodes .stkz figures into standalone SVG files.
"""
import zlib
import json
import math
import argparse

def stkz_to_svg(stkz_path: str, svg_out_path: str):
    with open(stkz_path, "rb") as f:
        data = f.read()

    # Payload starts at byte 56
    decompressed = zlib.decompress(data[56:])
    figure_data = json.loads(decompressed.decode("utf-8"))

    fig = figure_data.get("figure_types", [{}])[0]
    segments = fig.get("segments", [])
    name = fig.get("name", "figure")

    # Forward Kinematics pass to calculate node positions
    nodes = {}
    nodes[0] = (400.0, 300.0)

    for seg in segments:
        s_id = seg.get("segment_id")
        p_id = seg.get("parent_id")
        length = seg.get("length", 10.0)
        angle = seg.get("angle_rad", 0.0)

        px, py = nodes.get(p_id, (400.0, 300.0))
        nx = px + length * math.cos(angle)
        ny = py + length * math.sin(angle)
        nodes[s_id] = (nx, ny)

    # Calculate bounding box
    all_x = [pt[0] for pt in nodes.values()]
    all_y = [pt[1] for pt in nodes.values()]
    min_x, max_x = min(all_x) - 40, max(all_x) + 40
    min_y, max_y = min(all_y) - 40, max(all_y) + 40
    w = max(100.0, max_x - min_x)
    h = max(100.0, max_y - min_y)

    svg_lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{min_x} {min_y} {w} {h}" width="{w}" height="{h}">',
        f'  <defs><style>line {{ stroke-linecap: round; stroke-linejoin: round; }}</style></defs>',
        f'  <!-- Generated from {name} -->'
    ]

    for seg in segments:
        s_id = seg.get("segment_id")
        p_id = seg.get("parent_id")
        thick = seg.get("thickness", 4.0)
        c_raw = seg.get("color_rgb", 0)
        
        # Color parsing
        if isinstance(c_raw, int):
            r = (c_raw >> 16) & 0xFF
            g = (c_raw >> 8) & 0xFF
            b = c_raw & 0xFF
            color_str = f"rgb({r},{g},{b})"
        elif isinstance(c_raw, str):
            color_str = c_raw
        else:
            color_str = "#222222"

        px, py = nodes.get(p_id, (400.0, 300.0))
        nx, ny = nodes.get(s_id, (px, py))

        kind = seg.get("segment_kind", 0)
        if kind == 1:  # Circle
            rad = max(1.0, thick / 2.0)
            svg_lines.append(f'  <circle cx="{nx:.2f}" cy="{ny:.2f}" r="{rad:.2f}" fill="{color_str}" />')
        else:  # Line
            svg_lines.append(f'  <line x1="{px:.2f}" y1="{py:.2f}" x2="{nx:.2f}" y2="{ny:.2f}" stroke="{color_str}" stroke-width="{thick:.2f}" />')

    svg_lines.append('</svg>')

    with open(svg_out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(svg_lines))

    print(f"Generated SVG: {svg_out_path} ({len(segments)} segments)")

def main():
    parser = argparse.ArgumentParser(description="Convert a .stkz figure to SVG")
    parser.add_argument("input_stkz", help="Path to .stkz file")
    parser.add_argument("output_svg", help="Path to output .svg file")
    args = parser.parse_args()
    stkz_to_svg(args.input_stkz, args.output_svg)

if __name__ == "__main__":
    main()
