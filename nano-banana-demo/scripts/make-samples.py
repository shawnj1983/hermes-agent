#!/usr/bin/env python3
"""Tiny generated PNGs for the demo picker. No photo library needed."""

from __future__ import annotations

import pathlib
import struct
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[1] / "public" / "samples"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: pathlib.Path, width: int, height: int, rgb) -> None:
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        for x in range(width):
            raw.extend(rgb(x, y, width, height))
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )


def still_life(x: int, y: int, w: int, h: int) -> bytes:
    cx, cy = w * 0.48, h * 0.58
    dx, dy = (x - cx) / w, (y - cy) / h
    r2 = dx * dx * 2.2 + dy * dy
    table = int(28 + 18 * (y / h))
    if r2 < 0.045:
        return bytes((214, 168, 42))
    if r2 < 0.07:
        return bytes((120, 72, 28))
    if abs(x / w - 0.72) < 0.08 and 0.35 < y / h < 0.78:
        return bytes((86, 118, 62))
    return bytes((table + 40, table + 22, table))


def street(x: int, y: int, w: int, h: int) -> bytes:
    sky = int(70 + 50 * (1 - y / h))
    if y < h * 0.42:
        return bytes((sky, sky + 8, sky + 28))
    building = 30 + (x // 40 % 3) * 18
    if y < h * 0.78:
        lit = 180 if (x // 18 + y // 22) % 7 == 0 else building
        return bytes((lit, lit - 8 if lit > 40 else 20, 36))
    return bytes((48, 46, 44))


def studio(x: int, y: int, w: int, h: int) -> bytes:
    dx, dy = x / w - 0.5, y / h - 0.46
    r = (dx * dx + dy * dy * 1.15) ** 0.5
    if r < 0.22:
        shade = int(210 - 80 * (dy + 0.2))
        return bytes((shade, shade - 30, shade - 50))
    bg = int(36 + 40 * (1 - y / h))
    return bytes((bg + 8, bg, bg - 4 if bg > 8 else 8))


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    write_png(ROOT / "still-life.png", 640, 400, still_life)
    write_png(ROOT / "street.png", 640, 400, street)
    write_png(ROOT / "studio.png", 640, 400, studio)


if __name__ == "__main__":
    main()
