## 代码检索规则

本项目已建立 CodeGraph 代码知识图谱（.codegraph/）。

- 凡是涉及代码探索的任务（查找符号定义、调用链、影响面分析、理解模块结构、跨文件定位），必须优先调用 codegraph 的 MCP 工具（如 codegraph_explore），而不是先用 grep/glob/逐个读文件。
- 仅当 codegraph 返回为空、索引缺失或工具不可用时，才回退到常规文件检索，并提示我运行 codegraph sync 更新索引。
- 精确读取某个已知文件的具体内容时，可直接读文件，无需走图谱。