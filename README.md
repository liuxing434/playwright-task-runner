# Playwright Task Runner

A small Playwright-based task runner with locking, process supervision, log redaction and an optional server-side AI proxy.

这是一个轻量的 Node.js 任务运行器，使用 Playwright 启动浏览器，并提供任务调度、状态管理、进程监督与安全日志功能。

## 功能

- **任务定义与调度：** 任务接收 `page`、`log` 和 `signal`，用于操作页面、记录运行信息并响应停止信号。
- **状态管理：** 将状态以原子方式写入 JSON 文件，降低中断时产生不完整状态文件的风险。
- **进程监督：** 使用 PID 文件跟踪运行进程，并支持配置重启次数上限。
- **安全日志：** 结构化日志会递归脱敏；日志不会记录凭据、浏览器会话数据或授权请求头内容。
- **浏览器启动：** 通过 Playwright 启动浏览器。可用 `CX_BROWSER_PATH` 配置浏览器可执行文件路径、用 `CX_PROFILE_DIR` 配置用户配置目录；项目不写入特定机器的路径。
- **可选本地 AI 代理：** 默认关闭，仅监听本机地址，并只提供 `POST /v1/chat/completions` 和 `GET /v1/models`。上游凭据只由 Node 进程使用，不会注入网页。
- **本地示例：** 项目包含本地 mock 页面和示例任务；核心单元测试无需启动浏览器。

## 环境要求

- Node.js 20 或更新版本

## 安装与测试

```sh
npm install
npm test
```

`npm test` 运行核心单元测试，不需要浏览器。

## CLI

查看命令和选项：

```sh
node src/cli.js --help
```

## 环境变量

按需在运行环境中设置以下变量。路径和凭据应替换为本机配置，不要提交真实值。

| 变量 | 用途 | 示例值 |
| --- | --- | --- |
| `CX_BROWSER_PATH` | 浏览器可执行文件路径，可选 | `<browser-executable-path>` |
| `CX_PROFILE_DIR` | 浏览器用户配置目录，可选 | `<profile-directory>` |
| `CX_AI_PROXY_ENABLED` | 是否启用本地 AI 代理；默认关闭 | `false` |
| `CX_AI_PROXY_PORT` | 本地代理监听端口 | `<port>` |
| `CX_AI_KEY` | 上游服务凭据，仅由 Node 端使用 | `<placeholder>` |

## 本地开发

仓库提供本地 mock 页面与示例任务，可用于了解任务的 `page`、`log`、`signal` 接口。运行核心测试不依赖浏览器。
