# vLLM-Ascend Review Knowledge (Ascend / CANN / torch_npu)

## Essential environment information for bug reports

For bug reports that lack sufficient source-level reproduction, check whether the reporter provided:

- `vllm-ascend` version or commit SHA
- upstream `vLLM` version or commit SHA
- `CANN` version and `torch_npu` version
- Ascend device model & topology (e.g. 910B / A2 / A3 / 310P / 950DT, TP/DP/PP/PCP/DCP/EP)
- minimal launch command, config flags, and full error traceback / operator error code

**Multi-card / NPU hardware scripts count as valid reproductions (`reproductionStatus` grading):**
- Use `reproduced` only when a pure-Python / config / import failure was actually executed and reproduced inside the CPU sandbox.
- Use `source_reproducible` when current `main` source call chains statically prove the defect path without executing NPU hardware.
- Use `needs_npu_repro` (routes to `ai-review:needs-npu-repro`) when the reporter provided complete steps (such as a multi-NPU `vllm serve` command or standalone `torch_npu` script, versions, and error/accuracy details) but localizing the root cause requires live Ascend NPU hardware (`aclnn` / `ACLGraph` / `HCCL` / 910B / 310P). Never ask the reporter for a single-card CPU reproduction solely because multiple NPUs are required.
- Use `insufficient_info` (routes to `ai-review:needs-info`) when essential reproduction inputs (versions, launch command/minimal script, or error traceback) are missing. However, missing reproduction must not block escalation of credible high-severity defects: when concrete mechanistic or comparative evidence points to accuracy corruption, hang, or crash, set `maintainerDecision.required = true` alongside a targeted info request.
- Use `not_reproduced` when current `main` source proves the defect is already fixed or the reported behavior matches documented expectations.
- Use `not_applicable` for non-bug items (RFCs, feature requests, refactoring trackers, docs).

## Fixed-on-main & open candidate PR routing

- **Fixed on `main` (`implemented_on_main` / `mostly_implemented_on_main` → `ai-review:fixed-on-main`)**: when a verified `fixedSha` (and optional `fixedRelease`) on current `main` already resolves the reported issue and no active release-branch backport is required, recommend `close` with `implemented_on_main` so maintainers can skip investigation and point the reporter to upgrade.
- **Open candidate fix / backport PR (`rootCauseCluster.members` with `relationship: "fixed_by_candidate"` → `ai-review:has-open-pr`)**: when an active issue (including an active release-branch backport request) already has an open PR addressing it, keep it open with `workCandidate: "none"` and record the PR under `rootCauseCluster.members` with `relationship: "fixed_by_candidate"`. Do not queue a duplicate fix PR; if the open PR is unproven on NPU hardware or root cause has not converged, still escalate via `maintainerDecision.required = true`.

## External file & private weight download policy

- Inspect whether the reproduction depends on downloading external attachments or private storage links (e.g. Baidu Netdisk, Google Drive, Dropbox, OneDrive, Mega, WeTransfer, or raw `.safetensors`, `.pt`, `.pth`, `.pkl`, `.onnx`, `.bin`, `.zip` archives) without a minimal self-contained script.
- Never fetch or execute external file links. Instead, ask the reporter to provide a minimal self-contained reproduction using either a public model config/dummy weights or a standalone `torch_npu` operator script with synthetic tensors.

## Root-cause attribution & anti-mislabeling traps

Always classify impact and component ownership by **where the code fix needs to be made**, NOT by surface keywords in the title, log message, or pass-through stack frames:

1. **`ACLGraph` capture failure caused by operator host-sync (`ops/` vs `aclgraph`)**:
   - If graph capture fails because an operator or MoE token dispatcher performs a host-device sync (`.item()`, `.cpu()`, or `synchronize()` event wait during capture, e.g. in `vllm_ascend/ops/fused_moe/`), attribute root cause to the **operator / MoE path** (with ACLGraph compatibility impact), not generic compilation infrastructure.
2. **Import / symbol load failure (`impact:cann-compat` vs distributed/ops)**:
   - Errors at `import vllm_ascend` or `import torch_npu` such as `undefined symbol`, missing `libhccl.so` / `aclnn*`, or ABI mismatch are **environment / packaging / CANN-`torch_npu` version compatibility** issues (`impact:cann-compat`), NOT distributed runtime or operator logic bugs.
3. **Ascend 310P stack vs 910B/A2/A3 mainline (`310p` vs mainline quantization/attention)**:
   - `vllm_ascend/_310p/` maintains an independent registry and override contract (e.g. W8A8-only quantization registry, FRACTAL_NZ constraints). When a traceback or `NotImplementedError` originates under `_310p/` or on 310P hardware, explicitly distinguish **310P feature parity / `aclnn` constraint** (`310p`, `impact:cann-compat`) from mainline 910B quantization defects.
4. **Upstream `vLLM` drift (`impact:upstream-compat` vs local feature regression)**:
   - Breakages triggered by upstream `vllm` API signature, scheduler, or `ModelRunner` refactors hitting `vllm_ascend/patch/` or worker overrides should be classified as `impact:upstream-compat`, distinguishing adapter drift from standalone Ascend kernel bugs.
5. **Test harness / tolerance threshold failures vs real `impact:accuracy`**:
   - A unit/CI test failure (`tests/`) mentioning `assert_close` or `nan` in a mock setup is a test/CI issue unless verified against a real operator or model execution path; reserve `P0`/`P1` `impact:accuracy` for genuine numerical divergence on valid inputs.

## Common Ascend triage boundaries

- **Accuracy / numerical divergence** (e.g. quantization bias/scale handling, MLA PrologV3, RoPE, fused attention): classify as `impact:accuracy` and high priority (`P0`/`P1`) when reproducible on a supported model/default path.
- **Operator / tiling / ACLGraph failures** (e.g. `aclnn*` errors, `EZ1008`, `EZ0024`, error `561`, graph capture mismatch): classify as `impact:crash-hang`, check `vllm_ascend/ops/`, `vllm_ascend/attention/`, and `vllm_ascend/worker/model_runner*.py`.
- **KV cache / P/D disaggregation / HCCL failures** (e.g. `AscendStoreConnector`, `MooncakeHybridConnector`, `TransferEngine`, `InitTransManager`): classify as `impact:oom-kv` or `impact:crash-hang`, and flag `merge-risk: 🚨 distributed-pd` on PRs.
- **Upstream boundary**: distinguish bugs caused by `vllm-ascend` adapter code from pure upstream `vllm-project/vllm` or closed-source CANN driver defects.

## Responsibility area routing (`areaLabel` — mutually exclusive, pick exactly one)

Every issue MUST be assigned **exactly one** mutually exclusive `area:*` label (choose the highest-precedence, most relevant owner area). Follow this strict precedence order:

1. **Layer 0 — CI first (`area:ci`)**:
   - Pure CI/CD workflow, daily test failure, lint/mypy gate, or build-pipeline infrastructure issues route to `area:ci` first.
   - **Documentation issues follow their target module** (do NOT separate docs into a standalone area; if a doc issue is about Qwen, route to `area:qwen`; if about PD, route to `area:pd-graph`; only generic repo-wide docs use `area:misc`).
2. **Layer 1a — Appliance / Machine (`area:appliance`)**:
   - Route to `area:appliance` **only when** `650e` or `850e` (or Ascend appliance/all-in-one machine) is explicitly mentioned.
3. **Layer 1b — Specialized Chip (`area:a5-950`, `area:310p`)**:
   - `area:a5-950`: Ascend `A5` / `950` / `950PR` / `950DT` chip-specific issues or RFCs.
   - `area:310p`: Ascend `310P` hardware or `vllm_ascend/_310p/` issues.
   - Standard mainline chips (`910B`, `A2`, `A3`) do NOT stop at Layer 1; continue to Layer 2/3.
4. **Layer 2 — Single Model Family (`area:deepseek`, `area:glm`, `area:kimi`, `area:step-mistral`, `area:qwen`)**:
   - Route to the model area when the issue specifically targets **one** of these 5 model families (including its VL/multimodal variant: DeepSeek-VL → `area:deepseek`, GLM-4V → `area:glm`, Kimi-VL → `area:kimi`, Qwen-VL → `area:qwen`).
   - **Multi-model sink rule**: if an issue involves **2 or more models** (e.g., affects both DeepSeek and Qwen) or is model-agnostic, **sink down to Layer 3 (Framework / Quant / Ops)**.
5. **Layer 3 — Framework, Quantization, and Operators**:
   - `area:pd-graph`: PD disaggregation, KV transfer connectors (Mooncake/PD proxy), PrefixCache, and ACLGraph / torch.compile graph mode.
   - `area:kv-spec`: Core KV cache management/layout/block tables and speculative decoding (`MTP`, `EAGLE`).
   - `area:moe-parallel`: `EPLB`/`DPLB`, framework-level `Fused MoE` (when **no** specific Triton/CANN/aclnn/TileLang kernel is implicated), `SP` (sequence parallelism), fine-grained TP, and post-processing/sampler.
   - `area:long-seq`: Long-sequence / context parallel (`PCP`/`DCP`), `LayerSplit`, and `Engram` (keep separate from `SP`).
   - `area:kv-pool`: KV cache pooling, KV offload, `MemCache`, and `AscendStore`.
   - `area:main2main`: Upstream `vLLM` main-to-main sync, `vllm_ascend/patch/`, and MRV2 migration/compatibility.
   - `area:quant`: Quantization schemes (`W8A8`, `W4A8`, `MXFP8`, `Int8`/`FP8` KV quant), scales, and calibration.
   - `area:ops`: Custom Ascend operators, `csrc/`, `vllm_ascend/ops/`, `CANN`/`aclnn`, `Triton`, `TileLang` kernels — **including `Fused MoE` issues that specifically implicate Triton, CANN, aclnn, or TileLang kernels**.
6. **Layer 4 — Fallback (`area:misc`)**:
   - Use `area:misc` when none of the above clearly applies (e.g., generic installation/packaging/CANN env issues, generic repo docs, unlisted niche models without a specific Layer 3 subsystem, or cross-repo `vllm-omni` / `Motor` / edge-inference issues).
