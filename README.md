# ai-review-configs

业务社区的 AI Review 规则与标签独立配置仓，与引擎仓 [`mock-vllm/ai-review-service`](https://github.com/mock-vllm/ai-review-service) 完全解耦。

社区 Maintainer / 运营同学只需修改本仓文件并提交 PR（自动通过 CI 校验）即可调整优先级定义、分诊知识、标签白名单和静态预检规则，无需改动任何引擎代码。

## 目录结构

```text
├── profiles/                              # 仓库级接入 Profile（按 <repo-name>.json 命名）
│   ├── vllm-ascend.json                   # 上游 vllm-project/vllm-ascend 配置
│   └── mock-vllm-ascend.json              # 镜像验证仓 mock-vllm/mock-vllm-ascend 配置
├── communities/
│   └── vllm-ascend/                       # 社区共享业务规则（可被多个仓库 Profile 复用）
│       ├── labels.json                    # 优先级 (P0/P1/P2/...)、影响面、合入风险标签与白名单
│       ├── prechecks.json                 # PR Diff 确定性静态预检规则
│       └── context/
│           └── issue-triage.md            # 社区分诊规范、优先级判定细则与环境检查清单
├── scripts/
│   └── validate-configs.mjs               # 零依赖配置与正则安全校验脚本
└── .github/workflows/
    └── validate.yml                       # PR / Push 自动校验工作流
```

## 常见修改指南

1. **调整社区优先级规则（例如 P0 / P1 / P2）**：
   - 修改 `communities/<community>/labels.json` 中的 `priority_labels`（标签名、颜色、简述；引擎会自动把这里的列表动态注入 JSON Schema 强枚举）；
   - 修改 `communities/<community>/context/issue-triage.md`，写入详细的 P0 / P1 / P2 判定标准与举例。
2. **新增一个业务社区**：
   - 复制 `communities/vllm-ascend/` 为 `communities/<new-community>/`；
   - 在 `profiles/<repo-name>.json` 中新建仓库 Profile 并指向新社区目录；
   - 本地运行 `node scripts/validate-configs.mjs` 确认通过后提 PR。

## 在 `ai-review-service` 中启用本配置仓

在 `mock-vllm/ai-review-service` 仓库的 **Settings → Secrets and variables → Actions** 中配置：
- Variable `CONFIG_REPO` = `mock-vllm/ai-review-configs`
- Variable `CONFIG_REF` = `main`（可选，默认 `main`）
- Secret `CONFIG_REPO_TOKEN`（若本仓为私有仓，填入具有本仓 `contents: read` 权限的 Fine-grained PAT；若本仓公开则无需配置）
