#!/usr/bin/env python3
"""Compare two JSONL evaluations on their common sample IDs. Python 3.9+."""
import argparse
import json
from pathlib import Path
import sys


def unique_fields(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError("重复字段")
        obj[key] = value
    return obj


def reject_constant(_):
    raise ValueError("非法 JSON 数值")


def read_scores(path):
    scores = {}
    with Path(path).open(encoding="utf-8-sig") as stream:
        for line_no, line in enumerate(stream, 1):
            if not line.strip():
                continue
            location = f"{path} 第 {line_no} 行"
            try:
                item = json.loads(line, object_pairs_hook=unique_fields,
                                  parse_constant=reject_constant)
            except (ValueError, RecursionError) as exc:
                raise ValueError(f"{location} 的 JSON 无效或字段重复") from exc
            if not isinstance(item, dict):
                raise ValueError(f"{location} 需要 JSON 对象")
            key, passed = item.get("id"), item.get("pass")
            if (not isinstance(key, str) or not key or key != key.strip()
                    or not key.isprintable()):
                raise ValueError(f"{location} 的 id 应是可打印且首尾无空格的非空字符串")
            if key in scores:
                raise ValueError(f"{location} 的 id 重复")
            if type(passed) is not bool:
                raise ValueError(f"{location} 的 pass 只能用 true 或 false")
            scores[key] = passed
    if not scores:
        raise ValueError(f"{path} 没有样本")
    return scores


def score(values):
    values = list(values)
    count = sum(values)
    return {"pass": count, "total": len(values),
            "percent": round(100 * count / len(values), 2) if values else None}


def compare(before, after):
    common = sorted(before.keys() & after.keys())
    regressions = [k for k in common if before[k] and not after[k]]
    fixes = [k for k in common if not before[k] and after[k]]
    return {
        "all_before": score(before.values()), "all_after": score(after.values()),
        "paired_before": score(before[k] for k in common),
        "paired_after": score(after[k] for k in common),
        "change_pp": (round(100 * (len(fixes) - len(regressions)) / len(common), 2)
                      if common else None),
        "regressions": regressions, "fixes": fixes,
        "added": sorted(after.keys() - before.keys()),
        "missing": sorted(before.keys() - after.keys()),
    }


def display(result):
    def rate(key):
        row = result[key]
        return f"{row['pass']}/{row['total']} ({row['percent']:.2f}%)"

    lines = [f"全量通过率  {rate('all_before')} → {rate('all_after')}"]
    if result["change_pp"] is None:
        lines.append("没有共同 ID，不能计算同样本变化。")
    else:
        lines.append(f"同样本通过率  {rate('paired_before')} → {rate('paired_after')}"
                     f"  {result['change_pp']:+.2f} 个百分点")
    for key, label in [("regressions", "退步"), ("fixes", "修复"),
                       ("added", "新增"), ("missing", "缺失")]:
        ids = result[key]
        preview = "、".join(ids[:10]) + (" …" if len(ids) > 10 else "")
        lines.append(f"{label} {len(ids)}" + (f"  {preview}" if ids else ""))
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description="按 ID 对比两次 JSONL 评测结果。")
    parser.add_argument("before", help="旧版评测")
    parser.add_argument("after", help="新版评测")
    parser.add_argument("--json", action="store_true", help="输出完整 JSON 明细")
    parser.add_argument("--fail-on-regression", action="store_true",
                        help="共同样本出现退步时返回 1")
    args = parser.parse_args(argv)
    try:
        result = compare(read_scores(args.before), read_scores(args.after))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, ensure_ascii=False, indent=2) if args.json else display(result))
    if result["change_pp"] is None:
        return 3
    return int(args.fail_on_regression and bool(result["regressions"]))


if __name__ == "__main__":
    sys.exit(main())
