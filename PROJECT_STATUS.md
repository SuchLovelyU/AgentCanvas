# AgentCanvas 项目交接

**M2.1 至 M2.4 桌面模拟闭环已通过。** 在根目录执行 `pnpm dev`。正式应用使用 M1 和本机模拟 Worker，M0 真实接入仍是独立实验。

M2 收尾加入了[节点交互与结构化输出](docs/product/node-configuration.md)、本地 Agent 配置、能力库、附件和多窗口编辑。接手前先用 `git status --short --branch` 和 `git log -3 --oneline` 检查后续改动。产品范围见[总纲](docs/product/AgentCanvas-PRD.md)，验收编号见[首版规格](docs/product/AgentCanvas-MVP.md)。

## 已有证据

| 阶段 | 已验证 | 需要保留的边界 |
|---|---|---|
| M0 本机接入 | [真实实验报告](docs/validation/M0.md)记录了四节点协作、并行汇合、会话恢复和取消。[接入决策](docs/decisions/0001-codex-provider.md)说明选择 App Server 的原因。 | 实验在独立目录运行。只读策略仍允许读取工作目录外的测试文件。涉及敏感数据前须解决读取范围和子进程清理问题。 |
| M1 调度内核 | [验收报告](docs/validation/M1.md)覆盖 T05 至 T12 的内存模拟测试。[调度决策](docs/decisions/0002-coordinator.md)说明名额、取消确认和断连补收。 | 模拟执行端和进程内传输已验证。重启后内存记录消失。执行命令丢失时，仍需设计人工核实与释放名额的流程。 |
| M2 桌面工作区 | [测试与截图](docs/validation/M2.md)覆盖空白搭建、编辑、模板复用、工作区重启和四节点模拟运行。[桌面决策](docs/decisions/0003-desktop-runtime.md)说明接口和归档。 | 浅色方案 A。本地明文 JSON 支持历史复查，跨重启重试、真实执行和安装包尚未实现。 |

## M2 子阶段

[M2 计划与验证](docs/validation/M2.md) 按 M2.1 桌面工程、M2.2 可视化画布、M2.3 节点及工作空间、M2.4 调度与模拟运行推进。M3 接真实 Worker 和持久调度，M4 验证安装发布。

**M3 首项任务**　给运行宿主加入事务仓储契约测试。模拟快照、事件或待发命令任一写入失败，检查均不派发，重启后不重复执行。真实 Worker 接入前重新验证读取隔离和取消后的进程清理。

## 离线复查

依赖安装说明见[根目录说明](README.md)和[M0 实验说明](experiments/codex-m0/README.md)。在仓库根目录执行以下命令。

```powershell
pnpm --dir experiments/codex-m0 check
pnpm --dir experiments/codex-m0 test
pnpm check
pnpm test
pnpm build
pnpm e2e
```

M2 收尾复查通过了引擎与桌面端共 42 项测试、类型检查、格式检查、构建和 Electron 窗口测试。M0 独立实验沿用此前记录。此次未重新调用模型。M0 真实接入结果来自已归档的实验。

## 阶段收尾

每次交接只需更新本页的基线、已验证范围、剩余问题和下一步。将详细复现命令、结果和限制放入 `docs/validation/`。有影响后续开发的技术取舍时，在 `docs/decisions/` 记录选择、理由和复审条件。只有产品行为或验收条件变化时才调整 `docs/product/`。

可在阶段结束时直接使用下面这段话。

> 请根据代码、Git 变更和实际测试结果更新 PROJECT_STATUS.md。列出通过的验收项、模拟与真实验证的区别、待解决问题，以及下一步可执行的最小任务。链接已有报告，新证据补进相应阶段的报告。未运行的测试标为未验证。
