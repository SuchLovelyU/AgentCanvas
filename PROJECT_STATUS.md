# AgentCanvas 项目交接

**下一步是 M2 可视化编辑器。** 现有 HTML 原型可以试用交互，正式 Windows 桌面工程尚未建立。M0 和 M1 分别验证了真实 Codex 接入与独立调度，两者尚未集成。

本页基于 `main` 的 `a3f3bce` 整理。接手前先用 `git status --short --branch` 和 `git log -3 --oneline` 检查后续改动。产品范围见[总纲](docs/product/AgentCanvas-PRD.md)，验收编号见[首版规格](docs/product/AgentCanvas-MVP.md)。

## 已有证据

| 阶段 | 已验证 | 需要保留的边界 |
|---|---|---|
| M0 本机接入 | [真实实验报告](docs/validation/M0.md)记录了四节点协作、并行汇合、会话恢复和取消。[接入决策](docs/decisions/0001-codex-provider.md)说明选择 App Server 的原因。 | 实验在独立目录运行。只读策略仍允许读取工作目录外的测试文件。涉及敏感数据前须解决读取范围和子进程清理问题。 |
| M1 调度内核 | [验收报告](docs/validation/M1.md)覆盖 T05 至 T12 的内存模拟测试。[调度决策](docs/decisions/0002-coordinator.md)说明名额、取消确认和断连补收。 | 模拟执行端和进程内传输已验证。重启后内存记录消失。执行命令丢失时，仍需设计人工核实与释放名额的流程。 |

## M2 从哪一步开始

**建议第一步**　在 Windows 上启动 Electron 窗口，加载 React 和 TypeScript 界面，展示可编辑的四节点需求评审示例。用这个例子检查编辑器与引擎的接口。此步不需要真实模型调用。

1. 以[方案 A 原型](outputs/AgentCanvas-UI.html)为交互参考。左侧保留流水线与工作记录的父子关系。单击看只读概览，双击或按 Enter 打开节点页。历史详情保持只读。
2. 通过[引擎公开入口](packages/engine/src/index.ts)复用 `Workflow`、`Step` 与 `compile()`。节点坐标、选区、缩放和标签草稿由编辑器管理。保存草稿允许配置不完整，提交时再校验执行图。
3. 在示例中修改并保存一个角色，连接一条形成环路的边。验证能指出错误路径，且校验失败不派发任务。删除问题边后，检查汇总节点按连线顺序收到两个上游。
4. 后续覆盖 T01 至 T04、T17 的界面行为，记录重启后可恢复的实际范围。仅用样例数据通过的界面演示要单独标注。M3 再验证真实执行端、持久化和历史记录，M4 验证安装发布。

## 离线复查

依赖安装说明见[根目录说明](README.md)和[M0 实验说明](experiments/codex-m0/README.md)。在仓库根目录执行以下命令。

```powershell
pnpm --dir experiments/codex-m0 check
pnpm --dir experiments/codex-m0 test
pnpm check
pnpm test
```

在上述基线复查时，M0 类型检查和 12 项离线测试通过，M1 类型、格式检查和 28 项测试通过。此次未重新调用模型。M0 真实接入结果来自已归档的实验。

## 阶段收尾

每次交接只需更新本页的基线、已验证范围、剩余问题和下一步。将详细复现命令、结果和限制放入 `docs/validation/`。有影响后续开发的技术取舍时，在 `docs/decisions/` 记录选择、理由和复审条件。只有产品行为或验收条件变化时才调整 `docs/product/`。

可在阶段结束时直接使用下面这段话。

> 请根据代码、Git 变更和实际测试结果更新 PROJECT_STATUS.md。列出通过的验收项、模拟与真实验证的区别、待解决问题，以及下一步可执行的最小任务。链接已有报告，新证据补进相应阶段的报告。未运行的测试标为未验证。
