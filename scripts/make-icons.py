# 生成扩展图标（纯标准库，无需 Pillow）：蓝底白色对勾
import math
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "extension", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def render(size):
    ss = 4
    n = size * ss
    r = n * 0.24
    thick = n * 0.085
    pts = [(0.26, 0.53), (0.43, 0.69), (0.75, 0.34)]
    segs = [(pts[0], pts[1]), (pts[1], pts[2])]

    def dist_seg(px, py, a, b):
        ax, ay = a[0] * n, a[1] * n
        bx, by = b[0] * n, b[1] * n
        dx, dy = bx - ax, by - ay
        t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
        t = max(0.0, min(1.0, t))
        return math.hypot(px - (ax + dx * t), py - (ay + dy * t))

    def inside_bg(px, py):
        cx = min(max(px, r), n - r)
        cy = min(max(py, r), n - r)
        return (px - cx) ** 2 + (py - cy) ** 2 <= r * r

    buf = [[0.0, 0.0, 0.0, 0.0] for _ in range(n * n)]
    for y in range(n):
        for x in range(n):
            if inside_bg(x + 0.5, y + 0.5):
                d = min(dist_seg(x + 0.5, y + 0.5, a, b) for a, b in segs)
                t = max(0.0, min(1.0, (thick - d) / max(1.0, thick * 0.35)))
                # 蓝色底 + 白色对勾边缘抗锯齿
                buf[y * n + x] = [
                    37 + (255 - 37) * t,
                    99 + (255 - 99) * t,
                    235 + (255 - 235) * t,
                    255.0,
                ]

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in range(ss):
                for sx in range(ss):
                    p = buf[(y * ss + sy) * n + (x * ss + sx)]
                    for i in range(4):
                        acc[i] += p[i]
            k = ss * ss
            raw.extend(int(round(v / k)) for v in acc)
    return bytes(raw), size


def chunk(tag, data):
    return (
        struct.pack(">I", len(data))
        + tag
        + data
        + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


for size in (16, 32, 48, 128):
    raw, w = render(size)
    ihdr = struct.pack(">IIBBBBB", w, w, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(os.path.join(OUT_DIR, f"icon{size}.png"), "wb") as f:
        f.write(png)
print("icons written to", os.path.abspath(OUT_DIR))
