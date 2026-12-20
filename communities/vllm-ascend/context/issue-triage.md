# vLLM-Ascend Review Knowledge (Ascend / CANN / torch_npu)

## Essential environment information for bug reports

For bug reports that lack sufficient source-level reproduction, check whether the reporter provided:

- `vllm-ascend` version or commit SHA
- upstream `vLLM` version or commit SHA
- `CANN` version and `torch_npu` version
- Ascend device model & topology (e.g. 910B / A2 / A3 / 310P / 950DT, TP/DP/PP/PCP/DCP/EP)
- minimal launch command, config flags, and full error traceback / operator error code

**Multi-card / NPU hardware scripts count as valid reproductions:**
- A self-contained multi-NPU or multi-node `vllm serve` command / Python script with a public model configuration and clear error output or accuracy comparison counts as a valid reproduction, even though the review runner cannot execute NPU workloads locally. Never ask the reporter for a single-card CPU reproduction solely because multiple NPUs are required.
- Missing reproduction must not block escalation of credible high-severity defects: when a report provides concrete mechanistic or comparative evidence of accuracy corruption, hang, or crash, route to `ai-review:maintainer` alongside a targeted info request rather than burying it under `ai-review:needs-info`.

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
