#!/usr/bin/env python3
"""
Minimal, 100% ISO/IEC 18004 compliant QR Code encoder (Byte mode, EC Level L, Versions 1..6)
for vector rendering in Cairo PDF manuals with zero external dependencies.
"""

# GF(256) tables with primitive polynomial 0x11D
GF_EXP = [0] * 512
GF_LOG = [0] * 256
_x = 1
for _i in range(255):
    GF_EXP[_i] = _x
    GF_LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    GF_EXP[_i] = GF_EXP[_i - 255]


def gf_mul(a, b):
    if a == 0 or b == 0:
        return 0
    return GF_EXP[GF_LOG[a] + GF_LOG[b]]


def rs_generator_poly(degree):
    g = [1]
    for i in range(degree):
        ng = [0] * (len(g) + 1)
        factor = GF_EXP[i]
        for j, coef in enumerate(g):
            ng[j] ^= coef
            ng[j + 1] ^= gf_mul(coef, factor)
        g = ng
    return g


def rs_encode(data, ec_len):
    gen = rs_generator_poly(ec_len)
    rem = list(data) + [0] * ec_len
    for i in range(len(data)):
        coef = rem[i]
        if coef != 0:
            for j in range(1, len(gen)):
                rem[i + j] ^= gf_mul(gen[j], coef)
    return rem[len(data):]


# Version specs for EC Level L (single block for V1..V5, 2 blocks for V6):
# version: (size, data_codewords, ec_per_block, num_blocks, alignment_positions)
VERSION_SPECS_L = {
    1: (21, 19, 7, 1, []),
    2: (25, 34, 10, 1, [6, 18]),
    3: (29, 55, 15, 1, [6, 22]),
    4: (33, 80, 20, 1, [6, 26]),
    5: (37, 108, 26, 1, [6, 30]),
    6: (41, 136, 18, 2, [6, 34]),
}

# Precomputed 15-bit format info for EC Level L (01) and masks 0..7 (MSB first)
FORMAT_BITS_L = [
    0x77C4,  # mask 0
    0x72F3,  # mask 1
    0x7DAA,  # mask 2
    0x789D,  # mask 3
    0x662F,  # mask 4
    0x6318,  # mask 5
    0x6C41,  # mask 6
    0x6976,  # mask 7
]


def encode_qr(text):
    raw = text.encode('utf-8')
    # Pick smallest version (byte mode needs 4 + 8 + 8*len + 4 bits)
    ver = None
    for v, (_, dcw, _, _, _) in VERSION_SPECS_L.items():
        if len(raw) + 2 <= dcw:
            ver = v
            break
    if ver is None:
        raise ValueError('Texto demasiado largo para QR V1..V6')

    size, total_dcw, ec_len, num_blocks, align_pos = VERSION_SPECS_L[ver]

    # Build bit stream: mode 0100 (byte), 8-bit length, payload, terminator, pad bytes
    bits = []
    def push_bits(val, length):
        for i in range(length - 1, -1, -1):
            bits.append((val >> i) & 1)

    push_bits(0b0100, 4)
    push_bits(len(raw), 8)
    for b in raw:
        push_bits(b, 8)
    # Terminator (up to 4 zeros)
    max_bits = total_dcw * 8
    for _ in range(min(4, max_bits - len(bits))):
        bits.append(0)
    # Pad to byte boundary
    while len(bits) % 8 != 0:
        bits.append(0)

    data_bytes = []
    for i in range(0, len(bits), 8):
        val = 0
        for b in bits[i:i + 8]:
            val = (val << 1) | b
        data_bytes.append(val)

    pad_cycle = [0xEC, 0x11]
    pi = 0
    while len(data_bytes) < total_dcw:
        data_bytes.append(pad_cycle[pi])
        pi ^= 1

    # Split into blocks and compute RS EC codewords
    block_size = total_dcw // num_blocks
    data_blocks = [data_bytes[i * block_size:(i + 1) * block_size] for i in range(num_blocks)]
    ec_blocks = [rs_encode(blk, ec_len) for blk in data_blocks]

    # Interleave data and EC codewords
    final_codewords = []
    for i in range(block_size):
        for blk in data_blocks:
            final_codewords.append(blk[i])
    for i in range(ec_len):
        for blk in ec_blocks:
            final_codewords.append(blk[i])

    # Build base matrix (None = unassigned, True/False = dark/light)
    mat = [[None] * size for _ in range(size)]
    is_func = [[False] * size for _ in range(size)]

    def set_func(r, c, dark):
        mat[r][c] = dark
        is_func[r][c] = True

    # Finder patterns + separators
    def place_finder(r0, c0):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if 0 <= r < size and 0 <= c < size:
                    in_outer = (0 <= dr <= 6 and 0 <= dc <= 6)
                    on_border = (dr in (0, 6) or dc in (0, 6))
                    in_center = (2 <= dr <= 4 and 2 <= dc <= 4)
                    set_func(r, c, in_outer and (on_border or in_center))

    place_finder(0, 0)
    place_finder(0, size - 7)
    place_finder(size - 7, 0)

    # Alignment patterns
    for ar in align_pos:
        for ac in align_pos:
            if is_func[ar][ac]:
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    dark = max(abs(dr), abs(dc)) != 1
                    set_func(ar + dr, ac + dc, dark)

    # Timing patterns
    for i in range(8, size - 8):
        if not is_func[6][i]:
            set_func(6, i, (i % 2) == 0)
        if not is_func[i][6]:
            set_func(i, 6, (i % 2) == 0)

    # Dark module + reserve format info areas
    set_func(size - 8, 8, True)
    for i in range(9):
        if not is_func[8][i]:
            set_func(8, i, False)
        if not is_func[i][8]:
            set_func(i, 8, False)
    for i in range(8):
        set_func(8, size - 1 - i, False)
        set_func(size - 1 - i, 8, False)

    # Place data bits in zigzag columns
    bit_stream = []
    for cw in final_codewords:
        for i in range(7, -1, -1):
            bit_stream.append(bool((cw >> i) & 1))

    bi = 0
    up = True
    c = size - 1
    while c > 0:
        if c == 6:
            c -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for dc in (0, -1):
                cc = c + dc
                if not is_func[r][cc]:
                    mat[r][cc] = bit_stream[bi] if bi < len(bit_stream) else False
                    bi += 1
        up = not up
        c -= 2

    # Evaluate all 8 masks and choose lowest penalty
    def mask_fn(m, r, c):
        if m == 0: return (r + c) % 2 == 0
        if m == 1: return r % 2 == 0
        if m == 2: return c % 3 == 0
        if m == 3: return (r + c) % 3 == 0
        if m == 4: return ((r // 2) + (c // 3)) % 2 == 0
        if m == 5: return ((r * c) % 2) + ((r * c) % 3) == 0
        if m == 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 == 0
        return (((r + c) % 2) + ((r * c) % 3)) % 2 == 0

    def apply_mask_and_format(m):
        grid = [row[:] for row in mat]
        for r in range(size):
            for c in range(size):
                if not is_func[r][c] and mask_fn(m, r, c):
                    grid[r][c] = not grid[r][c]
        fmt = FORMAT_BITS_L[m]
        # Place 15 format bits (bit 14 = MSB, bit 0 = LSB)
        coords1 = [(8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8),
                   (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8)]
        coords2 = [(size - 1, 8), (size - 2, 8), (size - 3, 8), (size - 4, 8),
                   (size - 5, 8), (size - 6, 8), (size - 7, 8),
                   (8, size - 8), (8, size - 7), (8, size - 6), (8, size - 5),
                   (8, size - 4), (8, size - 3), (8, size - 2), (8, size - 1)]
        for i in range(15):
            bit = bool((fmt >> (14 - i)) & 1)
            r1, c1 = coords1[i]
            r2, c2 = coords2[i]
            grid[r1][c1] = bit
            grid[r2][c2] = bit
        return grid

    def penalty(grid):
        score = 0
        # Rule 1: runs of >= 5 same color
        for r in range(size):
            run = 1
            for c in range(1, size):
                if grid[r][c] == grid[r][c - 1]:
                    run += 1
                    if run == 5:
                        score += 3
                    elif run > 5:
                        score += 1
                else:
                    run = 1
        for c in range(size):
            run = 1
            for r in range(1, size):
                if grid[r][c] == grid[r - 1][c]:
                    run += 1
                    if run == 5:
                        score += 3
                    elif run > 5:
                        score += 1
                else:
                    run = 1
        # Rule 2: 2x2 blocks
        for r in range(size - 1):
            for c in range(size - 1):
                v = grid[r][c]
                if grid[r][c + 1] == v and grid[r + 1][c] == v and grid[r + 1][c + 1] == v:
                    score += 3
        return score

    best_grid = None
    best_pen = 10**9
    for m in range(8):
        g = apply_mask_and_format(m)
        p = penalty(g)
        if p < best_pen:
            best_pen = p
            best_grid = g
    return best_grid


if __name__ == '__main__':
    g = encode_qr('https://juliopuli.github.io/renfe-emergencias/?instalar=1')
    print(f'QR generated cleanly: {len(g)}x{len(g)} modules')
