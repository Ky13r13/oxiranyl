"""Regenerate embedded PTX with the isolated NVIDIA NVRTC 12.9 wheel."""
import ctypes as c
import os
from pathlib import Path
import sys

root = Path(__file__).resolve().parent
dll = next(Path(sys.argv[1]).resolve().rglob("nvrtc64_120_0.dll"))
os.environ["PATH"] = str(dll.parent) + os.pathsep + os.environ["PATH"]
with os.add_dll_directory(str(dll.parent)):
    lib = c.WinDLL(str(dll))
    p = c.c_void_p()
    source = (root / "src/compute.cu").read_bytes()
    if lib.nvrtcCreateProgram(c.byref(p), source, b"compute.cu", 0, None, None):
        raise RuntimeError("NVRTC initialization failed")
    options = (c.c_char_p * 2)(b"--gpu-architecture=compute_75", b"--std=c++17")
    status = lib.nvrtcCompileProgram(p, len(options), options)
    size = c.c_size_t()
    lib.nvrtcGetProgramLogSize(p, c.byref(size))
    log = c.create_string_buffer(size.value)
    lib.nvrtcGetProgramLog(p, log)
    if status:
        raise RuntimeError(log.value.decode())
    if lib.nvrtcGetPTXSize(p, c.byref(size)):
        raise RuntimeError("Missing PTX")
    output = c.create_string_buffer(size.value)
    if lib.nvrtcGetPTX(p, output):
        raise RuntimeError("PTX export failed")
    lib.nvrtcDestroyProgram(c.byref(p))
    (root / "src/compute.ptx").write_bytes(output.value.replace(b"\r\n", b"\n").rstrip() + b"\n")
