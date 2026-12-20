# AgentCanvas

Windows 优先的可视化智能体流水线工作空间。当前处于产品设计与原型验证阶段，尚未接入真实 Codex。

## 从这里开始

- [交互原型](outputs/AgentCanvas-UI.html) 默认打开工作记录。点左侧父级回到模板，选择子项查看当次输入与节点交接。试用数据刷新后重置。
- [需求阅读版](outputs/AgentCanvas-Reader.html) 汇集总纲和首版验收。
- [产品总纲](docs/product/AgentCanvas-PRD.md) 记录产品方向、架构和迭代范围。
- [首版规格](docs/product/AgentCanvas-MVP.md) 列出 21 项待验收场景。

## 目录与维护

`docs/product` 存放 Markdown 源文档。`design/prototype` 存放方案 A 的模板、工作记录和玻璃配色页面片段。`design/archive` 保留初代原型、首轮三方案和截图。`outputs` 为可直接打开的离线页面。`tools` 提供构建脚本。`work` 仅存临时验证文件。

使用 Python 3 运行 `python tools/build_ui.py` 合成单文件原型。安装 Markdown、beautifulsoup4 后运行 `python tools/build_reader.py` 更新阅读版。

新对话可从总纲第 01 节了解现状。下一阶段建议在独立目录验证 Codex 只读任务、事件输出、并行会话与取消，再开始正式桌面工程。
