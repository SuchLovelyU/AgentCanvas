# Codex M0 实验

实验只使用一个合成需求。默认测试不调用模型。先读 [验证报告](../../docs/validation/M0.md) 与 [架构决策](../../docs/decisions/0001-codex-provider.md)。

## 从仓库根目录运行

```powershell
Set-Location experiments/codex-m0
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
pnpm test
```

这里使用 Node.js 24.14 的原生 TypeScript 类型擦除功能，`tsc --noEmit` 另做静态检查。安装需访问包源或使用本地缓存。测试含已归档样本的离线复算。

以下命令需要 Windows、已授权的 `codex` 和就绪的 Windows 沙箱。前两项调用本机 App Server，不启动模型轮次。

```powershell
codex --version
pnpm probe
pnpm negative
```

`probe` 检查策略、临时文件读写与邻接目录的可读性。`negative` 尝试恢复刻意构造的无效线程，预期返回 `rpc:-32600`。这条断言与实测版本绑定。

## 显式运行真实示例

```powershell
pnpm live
```

一次完整运行发起 6 个 `turn/start`，不自动重试。前四轮为需求评审，第五轮在新进程中恢复 A，第六轮收到首段输出后立即请求取消。中断也可能产生用量。该计数不约束服务内部的网络重试。运行前可在当前终端设置 `M0_MODEL` 和 `M0_EFFORT`，默认 `gpt-6.3-astra` 和 `low` 仅代表本机通过验证的组合。

模型会收到角色、合成需求、测试编号、直接上游的最终文本，以及 Codex 自身加载的配置指令。M0 不读取项目源码作为模型输入。认证由本机 Codex 提供。适配器从本机配置提取外部工具的表名并覆盖启用状态，不改写配置文件。只在可信、无敏感指令的本机配置上运行。请勿用真实客户资料替换测试文本。

- 按毫秒输出可见事件。成功时可在 `runs/` 中查看当次 JSON 的 `answers.D` 及 `results.overlapMs`。`runs/` 已排除版本控制。仅把人工复查过的样本放入 `samples/`。
- 已归档样本不含本机路径、会话标识、认证、模型内部推理或恢复用私有记号。A 为恢复测试保留在本机 Codex 历史中，其他新线程请求 `ephemeral`。删除本地实验输出不会删除提供方历史。
- `missing-program-or-cwd` 先检查 `Get-Command codex` 和临时目录。`login` 检查本机授权。`unsafe-tools`、`thread-policy`、`sandbox-unavailable` 或 `write-probe` 时先核实安全配置，保持只读。`model-config` 核对可用模型及强度。
- `marker` 说明模型未遵循编号约定，不能直接断言调度错误。`turn-failed`、`timeout-*`、`cancel-unconfirmed`、`forced-exit` 或 `cleanup-unconfirmed` 时先核对本机进程及执行状态，不要自动重发。默认不记录原始错误流。
