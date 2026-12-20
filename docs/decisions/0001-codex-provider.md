# ADR 0001　用本机 Codex App Server 验证节点执行

2026-12-20 采纳，适用范围为 M0 与后续本机只读 Provider。下一次复审在 M1 执行契约稳定后。

## 决策依据

AgentCanvas 需要拿到每次执行的开始、输出、终态和身份，特别是区分取消请求回执与任务真正停止。下面的能力来自 OpenAI 官方资料。维护成本与适用性是结合本项目作出的判断。三条路径只有 App Server 进行了真实模型验证。

| 方式 | 接口与能力 | 在 AgentCanvas 中的成本和适用条件 |
|---|---|---|
| [CLI 命令行接口](https://developers.openai.com/codex/noninteractive/) | `codex exec --json` 按行输出事件，可指定工作目录、沙箱、模型，支持 `resume` 和最终结果文件 | 一次性脚本最省事。每轮处理进程退出和错误流。若通过杀进程取消，仍需单独确认执行端状态。适合最小诊断或批处理 |
| [TypeScript SDK 软件开发工具包](https://developers.openai.com/codex/sdk/) | 通过 `@openai/codex-sdk` 创建线程，`run`、`runStreamed` 和恢复线程减少手写解析 | 普通 Node.js 服务维护成本低，类型友好。要复用指定本机二进制、处理取消竞态或接入审批时，需要逐版本核对包装层暴露的接口和中止语义。本轮未安装或实测 SDK |
| [App Server](https://developers.openai.com/codex/app-server/) | 经标准输入输出传递按行分隔的 JSON-RPC 消息，提供线程、轮次、增量、用量、显式中断以及服务端发起的请求 | 适合需要运行细节的客户端。需自己处理握手、请求编号、并发通知、超时、子进程和版本差异。本机二进制仍将此命令标为实验性 |

选择第三种。PRD 曾建议从命令行结构化输出入手。这里直接调用同一个本机 `codex` 可执行文件的 `app-server --stdio` 子命令，一次覆盖恢复与中断，省去为三条路径重复付费。仅使用本地管道，不开放监听端口。工具和审批默认关闭，收到交互请求时拒绝并停止。

## 边界与取舍

```text
Studio（未来）    提交任务和观察进度
       ↓
Coordinator       保存依赖关系，决定哪个节点可以运行
       ↓  可序列化的请求与结果
Worker            创建临时目录，管理本机进程的生命周期
       ↓
Provider          设置 Codex 策略，转换事件，识别最终文本与中断
```

- `coordinator.ts` 只依赖一个执行函数。消息由角色、任务、节点、尝试号和有序的上游结果构成。可独立注入模拟执行器。M0 固定四节点，回调留在进程内。
- `worker.ts` 为一次尝试创建隔离目录和连接，在 `finally` 等待退出。`provider.ts` 与 `rpc.ts` 封装厂商接口。`main.ts` 只负责装配、设置样例断言和收集证据。没有 Electron、数据库或网络服务依赖。
- 每次尝试使用独立进程，便于区分生命周期及清理。代价是冷启动和内存。达到性能瓶颈后，再测一个服务承载多个线程的成本与故障影响。不要把进程共享当作上下文共享。
- 长会话仅用于单独的恢复实验。重试另开尝试，默认关闭。今后远程 Worker 接收逻辑工作区引用，本机解析路径和认证。跨设备需补充命令去重、事件序号、租约和状态核实。禁止把本地 App Server 管道直接暴露给网络客户端。

## 升级与退出条件

升级时先用 `codex app-server generate-ts --out work/m0-protocol` 从仓库根目录导出本机协议，检查 `ThreadStartResponse`、`TurnStartParams`、`ThreadItem` 和 `ThreadTokenUsageUpdatedNotification`，再跑离线测试和权限预检。禁止静默换到更宽松的模式。若版本变更频繁，且 SDK 已通过相同的取消、策略回读和事件测试，可在 Worker 内替换适配器。

参考 [官方权限说明](https://developers.openai.com/codex/permissions/)、[认证说明](https://developers.openai.com/codex/auth/) 和 [M0 实测报告](../validation/M0.md)。
