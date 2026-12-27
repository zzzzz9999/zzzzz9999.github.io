#!/usr/bin/env python3
"""Shift or linearly retime UTF-8 SRT subtitles without touching dialogue."""
import argparse
from fractions import Fraction
from pathlib import Path
import re

CLOCK = r"[0-9]{2,}:[0-5][0-9]:[0-5][0-9][,.][0-9]{3}"
TIMING = re.compile(rf"([ \t]*)({CLOCK})([ \t]*-->[ \t]*)({CLOCK})([ \t].*)?")
BREAK = re.compile(r"(\r\n|\r|\n)")


def parse_time(value):
    if not re.fullmatch(CLOCK, value):
        raise ValueError("时间格式应为 HH:MM:SS.mmm 或 HH:MM:SS,mmm")
    h, m, s, ms = map(int, re.split(r"[:,.]", value))
    return ((h * 60 + m) * 60 + s) * 1000 + ms


def clock(ms, separator=","):
    h, rest = divmod(ms, 3600000)
    m, rest = divmod(rest, 60000)
    s, millis = divmod(rest, 1000)
    return f"{h:02}:{m:02}:{s:02}{separator}{millis:03}"


def mapping(offset_ms=None, sync=None):
    if sync is None:
        if offset_ms is None:
            raise ValueError("需要偏移量或两组对齐点")
        return lambda t: t + offset_ms
    if offset_ms is not None or len(sync) != 2:
        raise ValueError("校正方式只能选一种，线性校正需要两个对齐点")

    def pair(value):
        if value.count("=") != 1:
            raise ValueError("对齐点格式为 原字幕时间=对应画面时间")
        return tuple(parse_time(s) for s in value.split("="))

    (x1, y1), (x2, y2) = map(pair, sync)
    if x2 <= x1 or y2 <= y1:
        raise ValueError("原时间与目标时间都必须严格递增")
    slope = Fraction(y2 - y1, x2 - x1)

    def retime(t):
        # Round once, to the nearest millisecond, with exact half ties upward.
        return (y1 + (t - x1) * slope + Fraction(1, 2)) // 1
    return retime


def adjust(data, transform):
    text = data.decode("utf-8")
    bom = "\ufeff" if text.startswith("\ufeff") else ""
    pieces = BREAK.split(text[len(bom):])
    lines = pieces[::2]
    i, count, preview = 0, 0, []
    while i < len(lines):
        if not lines[i].strip():
            i += 1
            continue
        first = i
        while i < len(lines) and lines[i].strip():
            i += 1
        if i - first < 3 or not re.fullmatch(r"[0-9]+", lines[first].strip()):
            raise ValueError(f"第 {first + 1} 行缺少有效的序号、时间行或正文")
        pos = first + 1
        match = TIMING.fullmatch(lines[pos])
        if not match:
            raise ValueError(f"第 {pos + 1} 行时间格式有误")
        # Reject a second numbered cue accidentally joined to this one.
        for k in range(first + 3, i):
            if lines[k - 1].strip().isdigit() and TIMING.fullmatch(lines[k]):
                raise ValueError(f"第 {k} 行前可能缺少字幕块之间的空行")
        indent, old_a, arrow, old_b, suffix = match.groups(default="")
        a, b = parse_time(old_a), parse_time(old_b)
        if b <= a:
            raise ValueError(f"第 {pos + 1} 行的结束时间应晚于开始时间")
        start, end = transform(a), transform(b)
        if start < 0:
            raise ValueError(f"第 {pos + 1} 行校正后早于零点，请减小提前量或重新选择对齐点")
        if end <= start:
            raise ValueError(f"第 {pos + 1} 行校正后字幕时长不足 1 毫秒")
        new_line = indent + clock(start, old_a[-4]) + arrow + clock(end, old_b[-4]) + suffix
        pieces[2 * pos] = new_line
        if count < 3:
            preview.append(f"{lines[pos]}  →  {new_line}")
        count += 1
    if not count:
        raise ValueError("没有找到字幕块")
    return (bom + "".join(pieces)).encode("utf-8"), count, preview


def main():
    parser = argparse.ArgumentParser(description="调整 UTF-8 SRT 字幕。默认只预览，不写文件。")
    parser.add_argument("source", type=Path, help="原始 SRT 字幕")
    parser.add_argument("-o", "--output", type=Path, help="新文件路径，不覆盖已有文件")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--offset-ms", type=int, help="整段偏移毫秒数，正值延后，负值提前")
    mode.add_argument("--sync", nargs=2, metavar="原时间=目标时间", help="两组对齐点，HH:MM:SS.mmm")
    args = parser.parse_args()
    try:
        transform = mapping(args.offset_ms, args.sync)
        data, count, preview = adjust(args.source.read_bytes(), transform)
        if args.output:
            with args.output.open("xb") as stream:
                stream.write(data)
    except FileExistsError:
        parser.error("输出文件已存在，请换一个新文件名")
    except UnicodeDecodeError:
        parser.error("请先把字幕转换为 UTF-8 编码")
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print(f"共 {count} 条字幕，" + (f"已写入 {args.output}" if args.output else "仅预览，未写入文件"))
    print(*preview, sep="\n")


if __name__ == "__main__":
    main()
