"""Bounded map decimation for display. Never rewrites the original."""
import array
import math
import struct
import sys


def exact(stream, length):
    part = stream.read(length)
    if len(part) != length:
        raise ValueError("Truncated MRC data.")
    return part


def preview(stream, limit=112):
    header = bytearray(exact(stream,1024))
    if header[208:212] != b'MAP ':
        raise ValueError("Expected an MRC2014/CCP4 MAP header.")
    order = '>' if header[212:214] == b'\x11\x11' else '<'
    nx,ny,nz,mode,*starts = struct.unpack_from(order+'7i',header)
    grid = struct.unpack_from(order+'3i', header,28)
    cell = struct.unpack_from(order+'6f',header,40)
    axes = struct.unpack_from(order+'3i',header,64)
    ext = struct.unpack_from(order+'i',header,92)[0]
    origin = struct.unpack_from(order+'3f',header,196)
    if (not all(0 < n <= 65536 for n in (nx,ny,nz,*grid)) or nx*ny*nz>2**35
            or not 0 <= ext <= 64*1024**2 or sorted(axes)!=[1,2,3]
            or not all(math.isfinite(n) and n>0 for n in cell)
            or not all(math.isfinite(n) for n in origin)):
        raise ValueError("Invalid or oversized map dimensions, spacing or axes.")
    code = {0:"b",1:"h",2:"f",6:"H"}.get(mode)
    if not code:
        raise ValueError("Display supports real MRC modes 0, 1, 2 and 6.")
    width = array.array(code).itemsize
    step = max(1,math.ceil(max(nx,ny,nz)/limit))
    remaining = ext
    while remaining:
        remaining -= len(exact(stream,min(remaining,65536)))
    values = array.array('f')
    for z in range(nz):
        if z%step:
            remaining = nx*ny*width
            while remaining:
                remaining -= len(exact(stream,min(remaining,1024**2)))
            continue
        for y in range(ny):
            raw = exact(stream,nx*width)
            if y%step == 0:
                row = array.array(code,raw)
                if (order=='<') != (sys.byteorder=='little'):
                    row.byteswap()
                values.extend(iter(row[::step]))
    if not all(map(math.isfinite,values)):
        raise ValueError("Map contains non-finite samples.")
    # Keep the unit cell angles and axis permutation. The preview is a separate grid.
    out = bytearray(1024)
    dims = [(n+step-1)//step for n in (nx,ny,nz)]
    struct.pack_into('<4i',out,0,*dims,2)
    if any(starts) and not any(origin):
        if not all(abs(a-90)<1e-4 for a in cell[3:]):
            raise ValueError("Non-orthogonal start offsets need a specialist map reader.")
        origin = [0.]*3
        for start,axis in zip(starts,axes):
            origin[axis-1] = start*cell[axis-1]/grid[axis-1]
    struct.pack_into('<3i6f3i',out,28,*grid,*(v*step for v in cell[:3]),*cell[3:],*axes)
    struct.pack_into('<3f',out,76,min(values),max(values),sum(values)/len(values))
    struct.pack_into('<3f',out,196,*origin)
    out[208:216]=b'MAP DA\x00\x00'
    if sys.byteorder!='little':
        values.byteswap()
    return bytes(out)+values.tobytes(), step
