# AgentCanvas

Windows 优先的可视化智能体流水线工作空间。已在独立实验中跑通本机 Codex 四节点评审。交互原型仍使用模拟数据，正式桌面工程尚未启动。

## 从这里开始

- [M0 实测报告](docs/validation/M0.md) 包含真实时间线、Token 统计、权限边界及限制。
- [运行 TypeScript 实验](experiments/codex-m0/README.md) 可先离线测试，再按需调用本机 Codex。
- [Codex 接入决策](docs/decisions/0001-codex-provider.md) 比较 CLI、SDK 和 App Server。

- [交互原型](outputs/AgentCanvas-UI.html) 默认打开工作记录。点左侧父级回到模板，选择子项查看当次输入与节点交接。试用数据刷新后重置。
- [需求阅读版](outputs/AgentCanvas-Reader.html) 汇集总纲和首版验收。
- [产品总纲](docs/product/AgentCanvas-PRD.md) 记录产品方向、架构和迭代范围。
- [首版规格](docs/product/AgentCanvas-MVP.md) 列出 21 项待验收场景。

## 目录与维护

`docs/product` 存放 Markdown 源文档。`design/prototype` 存放方案 A 的模板、工作记录和玻璃配色页面片段。`design/archive` 保留初代原型、首轮三方案和截图。`outputs` 为可直接打开的离线页面。`tools` 提供构建脚本。`work` 仅存临时验证文件。

使用 Python 3 运行 `python tools/build_ui.py` 合成单文件原型。安装 Markdown、beautifulsoup4 后运行 `python tools/build_reader.py` 更新阅读版。

新对话可从总纲第 01 节了解现状。下一阶段为 M1，先在无界面环境实现和测试调度内核。

## 版本管理

`main` 保存可复现的阶段成果。从最新的 `main` 创建短期分支，按功能提交 `feat`、`test`、`fix` 或 `docs`。提交前用 `git diff --cached` 检查改动与敏感信息，合入前跑相关测试和 `git diff --check`。分支可直接向前推进时用 `git merge --ff-only` 保留分阶段提交。若远程有新提交，先抓取并检查差异。公开历史需要撤销时优先用 `git revert` 追加反向提交。
