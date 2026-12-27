# EvalDelta

两个版本的通过率从 75% 涨到 80%。打开同一批题一看，原来答对的三道题里，有一道现在答错了。

EvalDelta 用样本 ID 对齐两份 JSONL 评测结果，列出退步、修复、新增和缺失的样本。适合比较模型、提示词或检索策略更新前后的效果。Python 3.9+，只用标准库，全程离线。

## 快速开始

下载 [eval_delta.py](./eval_delta.py)、[before.jsonl](./before.jsonl) 和 [after.jsonl](./after.jsonl)，在这个目录执行以下命令。Windows 可把 `python3` 换成 `py -3`。

```sh
python3 eval_delta.py before.jsonl after.jsonl
```

仓库里的合成样例会输出

```text
全量通过率  3/4 (75.00%) → 4/5 (80.00%)
同样本通过率  3/3 (100.00%) → 2/3 (66.67%)  -33.33 个百分点
退步 1  tool-02
修复 0
新增 2  new-05、new-06
缺失 1  old-04
```

旧版失败的 `old-04` 不在新评测中，新增两条都通过。打开 `tool-02` 对应的两次运行记录，才知道哪一步发生了变化。工具不推断失败原因。

## 接入自己的评测流程

每行一个 JSON 对象，`id` 是唯一、非空、首尾无空格的可打印字符串，`pass` 是布尔值。两次运行复用相同的 ID 和打分标准。字段顺序不限，额外字段不参与计算。

```json
{"id":"lookup-014","pass":false}
```

同样本变化按「修复数减退步数，再除以共同 ID 数」计算，单位为百分点。若题目或评分标准已变化，请先处理这些差异。样本较少时，一道题就可能大幅改变比例。

```sh
python3 eval_delta.py before.jsonl after.jsonl --json
python3 eval_delta.py before.jsonl after.jsonl --fail-on-regression
```

默认每类预览前 10 个 ID，`--json` 输出完整列表。报告中包含样本 ID，分享前请检查是否有敏感标识。输入文件保持原样，无匹配时变化值为 `null`。

| 退出码 | 含义 |
| --- | --- |
| 0 | 完成比较，未触发失败条件 |
| 1 | 开启了 `--fail-on-regression`，且至少一个共同样本从通过变成失败 |
| 2 | 文件、参数或数据有误，例如重复 ID |
| 3 | 两份有效数据没有共同 ID |

用 `python3 -m unittest -v test_eval_delta.py` 运行测试。项目采用 [MIT 许可](../LICENSE)。
