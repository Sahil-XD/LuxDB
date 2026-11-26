"""Tiny reader for RIPE RIS raw BGP update files (MRT format, RFC 6396).
Only what the demo needs: IPv4 announcements and withdrawals, with their AS path."""
import gzip
import struct


def _prefixes(buf, i, end):
    out = []
    while i < end:
        bits = buf[i]
        n = (bits + 7) // 8
        raw = buf[i + 1:i + 1 + n] + bytes(4 - n)
        out.append(".".join(str(b) for b in raw) + "/" + str(bits))
        i += 1 + n
    return out


def _as_path(attrs, as4):
    i, size = 0, 4 if as4 else 2
    while i < len(attrs):
        flags, code = attrs[i], attrs[i + 1]
        if flags & 0x10:
            length = struct.unpack(">H", attrs[i + 2:i + 4])[0]; i += 4
        else:
            length = attrs[i + 2]; i += 3
        if code == 2:  # AS_PATH
            path, j = [], i
            while j < i + length:
                seg_len = attrs[j + 1]; j += 2
                for _ in range(seg_len):
                    path.append(int.from_bytes(attrs[j:j + size], "big")); j += size
            return path
        i += length
    return []


def read_updates(path):
    """Yield (time, peer_as, kind, prefix, as_path). kind is 'A' (announce) or 'W' (withdraw)."""
    data = gzip.open(path).read()
    i = 0
    while i + 12 <= len(data):
        ts, mtype, sub, length = struct.unpack(">IHHI", data[i:i + 12])
        body = data[i + 12:i + 12 + length]
        i += 12 + length
        if mtype == 17:                 # BGP4MP_ET has 4 extra bytes of microseconds
            body = body[4:]
        if mtype not in (16, 17) or sub not in (1, 4, 6, 7):
            continue
        as4 = sub in (4, 7)
        a = 4 if as4 else 2
        peer_as = int.from_bytes(body[0:a], "big")
        afi = struct.unpack(">H", body[2 * a + 2:2 * a + 4])[0]
        ip_len = 4 if afi == 1 else 16
        msg = body[2 * a + 4 + 2 * ip_len:]
        if len(msg) < 19 or msg[18] != 2:   # 2 = UPDATE
            continue
        wlen = struct.unpack(">H", msg[19:21])[0]
        for p in _prefixes(msg, 21, 21 + wlen):
            yield ts, peer_as, "W", p, []
        k = 21 + wlen
        alen = struct.unpack(">H", msg[k:k + 2])[0]
        attrs = msg[k + 2:k + 2 + alen]
        nlri = _prefixes(msg, k + 2 + alen, len(msg))
        if nlri:
            path = _as_path(attrs, as4)
            for p in nlri:
                yield ts, peer_as, "A", p, path
