"""全プロセスの情報を、Windows に 1 回だけ問い合わせてまとめて取る（NtQuerySystemInformation の SystemProcessInformation）。

psutil.process_iter で memory_info・io_counters・cpu_times を 1 つずつ取ると、権限の足りない Windows の内部のプロセス
（約 150 個）は 1 つあたり約 17ms かかっていた（そのたびに全プロセスを調べ直す遠回りをするため）。
1 周で約 2〜6 秒・CPU のコア 1 つの約 70% を使い続けていた（2026-12-01 に測定）。
ここでは 1 回の問い合わせで、同じ意味の値（作業セット・確定済み・CPU 時間・読み書きの量・親・作られた時刻）を全部受け取る。
使えないとき（Windows 以外・呼び出しの失敗）は None を返すので、呼ぶ側は今までどおり psutil を使う。
外へは何も送らない。読むだけ。
"""
import ctypes
import sys
import threading
from collections import namedtuple

MemInfo = namedtuple("MemInfo", "rss private")
IoInfo = namedtuple("IoInfo", "read_bytes write_bytes")
CpuTimes = namedtuple("CpuTimes", "user system")

_EPOCH_DIFF = 11644473600.0  # 1601-01-01 から 1970-01-01 までの秒


class _UStr(ctypes.Structure):
    _fields_ = [("Length", ctypes.c_ushort), ("MaximumLength", ctypes.c_ushort), ("Buffer", ctypes.c_void_p)]


class _SPI(ctypes.Structure):
    """SYSTEM_PROCESS_INFORMATION（64 ビット版の並び）"""
    _fields_ = [
        ("NextEntryOffset", ctypes.c_ulong),
        ("NumberOfThreads", ctypes.c_ulong),
        ("WorkingSetPrivateSize", ctypes.c_longlong),
        ("HardFaultCount", ctypes.c_ulong),
        ("NumberOfThreadsHighWatermark", ctypes.c_ulong),
        ("CycleTime", ctypes.c_ulonglong),
        ("CreateTime", ctypes.c_longlong),
        ("UserTime", ctypes.c_longlong),
        ("KernelTime", ctypes.c_longlong),
        ("ImageName", _UStr),
        ("BasePriority", ctypes.c_long),
        ("UniqueProcessId", ctypes.c_void_p),
        ("InheritedFromUniqueProcessId", ctypes.c_void_p),
        ("HandleCount", ctypes.c_ulong),
        ("SessionId", ctypes.c_ulong),
        ("UniqueProcessKey", ctypes.c_void_p),
        ("PeakVirtualSize", ctypes.c_size_t),
        ("VirtualSize", ctypes.c_size_t),
        ("PageFaultCount", ctypes.c_ulong),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
        ("PrivatePageCount", ctypes.c_size_t),
        ("ReadOperationCount", ctypes.c_longlong),
        ("WriteOperationCount", ctypes.c_longlong),
        ("OtherOperationCount", ctypes.c_longlong),
        ("ReadTransferCount", ctypes.c_longlong),
        ("WriteTransferCount", ctypes.c_longlong),
        ("OtherTransferCount", ctypes.c_longlong),
    ]


_ok = sys.platform == "win32" and ctypes.sizeof(ctypes.c_void_p) == 8
_buf = None
_lock = threading.Lock()   # _buf は 1 つだけなので、2 つのスレッド（プロセス一覧と 30）が同時に使わないように
if _ok:
    try:
        _nt = ctypes.WinDLL("ntdll")
        _q = _nt.NtQuerySystemInformation
        _q.argtypes = [ctypes.c_ulong, ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(ctypes.c_ulong)]
        _q.restype = ctypes.c_long
    except Exception:
        _ok = False


# psutil と名前をそろえる（取り残しの除外や、画面の名前が変わらないように）
_RENAME = {"Memory Compression": "MemCompression"}


class Row:
    """psutil.process_iter が返すものと同じ形（.pid と .info）"""
    __slots__ = ("pid", "info")

    def __init__(self, pid, info):
        self.pid, self.info = pid, info


CpuStats = namedtuple("CpuStats", "ctx_switches interrupts soft_interrupts syscalls")


def _ask(cls, size):
    buf, need = ctypes.create_string_buffer(size), ctypes.c_ulong(0)
    if _q(cls, buf, size, ctypes.byref(need)) != 0:
        raise OSError(f"NtQuerySystemInformation({cls})")
    return memoryview(buf).cast("B")[:need.value // 4 * 4].cast("I")   # どれも 32 ビットの数の並び


def cpu_stats():
    """切り替え・割り込み・DPC・システムコールの、起動からの回数（どれも 32 ビットで一周する）。使えなければ None。
    psutil.cpu_stats() は使わない: 7.2.2 は返したメモリをそのあとで読むので、0.5 秒ごとに呼ぶとまれに Python ごと落ちる
    （_psutil_windows.pyd+0x26d4、c0000005。2026-11-29〜12-23 に 6 回。落ちた記録も残らない）"""
    if not _ok:
        return None
    try:
        perf = _ask(2, 4096)        # SystemPerformanceInformation: 0x128 = ContextSwitches、0x134 = SystemCalls
        cores = _ask(8, 48 * 256)   # SystemProcessorPerformanceInformation: 1 コア 48 バイト、0x28 = InterruptCount
        intr = _ask(23, 24 * 256)   # SystemInterruptInformation: 1 コア 24 バイト、4 = DpcCount
        return CpuStats(perf[0x128 // 4], sum(cores[10::12]) & 0xFFFFFFFF, sum(intr[1::6]) & 0xFFFFFFFF, perf[0x134 // 4])
    except (OSError, IndexError):
        return None


def snapshot():
    """全プロセスの Row の一覧。使えなければ None"""
    if not _ok:
        return None
    with _lock:
        return _snapshot()


def _snapshot():
    global _buf
    try:
        size = len(_buf) if _buf is not None else 1 << 20
        need = ctypes.c_ulong(0)
        for _ in range(6):
            if _buf is None or len(_buf) < size:
                _buf = ctypes.create_string_buffer(size)
            st = _q(5, _buf, len(_buf), ctypes.byref(need))  # 5 = SystemProcessInformation
            if st == 0:
                break
            if st & 0xFFFFFFFF == 0xC0000004:  # 大きさが足りない
                size = max(size * 2, need.value + (1 << 16))
                continue
            return None
        else:
            return None
        base = ctypes.addressof(_buf)
        off, out = 0, []
        while True:
            e = _SPI.from_address(base + off)
            pid = e.UniqueProcessId or 0
            if pid == 0:
                name = "System Idle Process"
            elif e.ImageName.Buffer and e.ImageName.Length:
                name = ctypes.wstring_at(e.ImageName.Buffer, e.ImageName.Length // 2)
            else:
                name = "System" if pid == 4 else ""
            name = _RENAME.get(name, name)
            # psutil と同じく、System Idle Process と System の作られた時刻は 0
            ct = 0.0 if pid in (0, 4) or e.CreateTime <= 0 else e.CreateTime / 1e7 - _EPOCH_DIFF
            out.append(Row(pid, {
                "pid": pid,
                "name": name,
                "ppid": e.InheritedFromUniqueProcessId or 0,
                "memory_info": MemInfo(e.WorkingSetSize, e.PagefileUsage),
                "io_counters": IoInfo(e.ReadTransferCount, e.WriteTransferCount),
                "create_time": ct,
                "cpu_times": CpuTimes(e.UserTime / 1e7, e.KernelTime / 1e7),
            }))
            if not e.NextEntryOffset:
                break
            off += e.NextEntryOffset
        return out
    except Exception:
        return None
