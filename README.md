# AgentCanvas

Windows 优先的可视化智能体流水线工作空间。M1 已实现独立的 TypeScript 调度内核，M0 已在单独实验中跑通本机 Codex 四节点评审。M2 桌面工程在 `apps/desktop`，仅使用本地模拟。

## M2 桌面工作区

在画布上编排节点，用[交互与结构化输出](docs/product/node-configuration.md)指定每条连线传递的字段。选择“原始输入”的节点直接接收用户输入。任务可以附带图片、视频和文档。

从左下角“本地计算机”打开设置，检测本机 Agent、配置默认模型和连接，或在节点编辑窗口选择可用的 Skill 和 MCP。当前桌面运行使用模拟 Worker，配置真实 Agent 后仍可离线验证流程。

## 从这里开始

先看[项目交接](PROJECT_STATUS.md)，了解已验证的范围、剩余问题和下一步任务。

- [M2 桌面验收与截图](docs/validation/M2.md) 和 [桌面架构决策](docs/decisions/0003-desktop-runtime.md) 记录模拟运行的复现步骤与存储边界。
- [M1 调度验收报告](docs/validation/M1.md) 可复算并行时间，查看重试、取消与断连结果。
- [调度器架构决策](docs/decisions/0002-coordinator.md) 介绍状态裁决、执行名额与消息去重。
- [引擎源码](packages/engine/src/coordinator.ts) 与 [模拟执行器](packages/engine/simulation/harness.ts) 可独立运行和测试。
- [M0 实测报告](docs/validation/M0.md) 包含真实时间线、Token 统计、权限边界及限制。
- [运行 TypeScript 实验](experiments/codex-m0/README.md) 可先离线测试，再按需调用本机 Codex。
- [Codex 接入决策](docs/decisions/0001-codex-provider.md) 比较 CLI、SDK 和 App Server。

- [交互原型](outputs/AgentCanvas-UI.html) 默认打开工作记录。点左侧父级回到模板，选择子项查看当次输入与节点交接。试用数据刷新后重置。
- [需求阅读版](outputs/AgentCanvas-Reader.html) 汇集总纲和首版验收。
- [产品总纲](docs/product/AgentCanvas-PRD.md) 记录产品方向、架构和迭代范围。
- [首版规格](docs/product/AgentCanvas-MVP.md) 列出 21 项待验收场景。

## 启动桌面端

在 Windows 安装下文对应的 Node.js 和 pnpm 版本。首次下载 Electron 二进制需要联网。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm --dir apps/desktop exec install-electron
pnpm dev
```

`pnpm build` 构建到 `apps/desktop/out`，`pnpm start` 打开构建产物。停止开发模式后执行 `pnpm build` 和 `pnpm e2e` 用临时用户目录测试真实窗口。证据见 [M2 验收记录](docs/validation/M2.md)。

### 试用四节点评审

画布支持双指滑动平移，捏合或 Ctrl 加滚轮缩放。普通滚轮默认平移，Shift 加滚轮横向平移。拖动左侧栏分界线调节宽度，双击恢复默认值。

1. 单击节点查看概览。双击或选中按 Enter 编辑角色，Ctrl+S 保存。按住 Shift 拖出选框，Ctrl+D 复制，Delete 删除。拖动右侧端口连接下一节点的左侧端口，点击连线可断开。
2. 输入任务，点击输入栏的提交按钮。在左侧工作记录查看进度，双击汇总验收核对两份上游文本。点击父级返回模板。
3. 将“正常执行”切换为“技术评审首次失败”，再次运行并重试。通过文字复盘查找失败与重试事件。仅成功的记录提供回放。

工作区 `studio-v1.json`、运行记录 `runs-v1` 和附件 `attachments` 存放在 Electron 用户数据目录中，内容未加密。连接配置中的 API Key 使用系统加密保存。模拟 Worker 只生成测试文本。正式端尚未接入真实模型，历史记录重启后只读。

## 运行调度演示

使用 Node.js 24.14.0 和 pnpm 11.25.0 在仓库根目录运行。演示覆盖串行、两种并行顺序、局部重试、断连补收和取消。全程使用模拟时钟，无需 Codex 登录。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
pnpm test
pnpm demo
```

## 目录与维护

`packages/engine` 是首个工作区包。`experiments/codex-m0` 保留独立依赖和锁文件。正式调度器尚未连接 M0 的真实执行程序。

`docs/product` 存放 Markdown 源文档。`design/prototype` 存放方案 A 的模板、工作记录和玻璃配色页面片段。`design/archive` 保留初代原型、首轮三方案和截图。`outputs` 为可直接打开的离线页面。`tools` 提供构建脚本。`work` 仅存临时验证文件。

使用 Python 3 运行 `python tools/build_ui.py` 合成单文件原型。安装 Markdown、beautifulsoup4 后运行 `python tools/build_reader.py` 更新阅读版。

阶段结束时更新[项目交接](PROJECT_STATUS.md)。验收证据放在 `docs/validation`，技术选择和理由放在 `docs/decisions`。

## 开源许可

AgentCanvas 采用 [MIT 许可证](LICENSE)。第三方 Agent 图标保留[原始来源和许可声明](apps/desktop/src/renderer/assets/agents/README.md)。

## 版本管理

`main` 保存可复现的阶段成果。从最新的 `main` 创建短期分支，按功能提交 `feat`、`test`、`fix` 或 `docs`。提交前用 `git diff --cached` 检查改动与敏感信息，合入前跑相关测试和 `git diff --check`。分支可直接向前推进时用 `git merge --ff-only` 保留分阶段提交。若远程有新提交，先抓取并检查差异。公开历史需要撤销时优先用 `git revert` 追加反向提交。
