# vLLM-Ascend Review Knowledge (Ascend / CANN / torch_npu)

## Essential environment information for bug reports

For bug reports that lack sufficient source-level reproduction, check whether the reporter provided:

- `vllm-ascend` version or commit SHA
- upstream `vLLM` version or commit SHA
- `CANN` version and `torch_npu` version
- Ascend device model & topology (e.g. 910B / A2 / A3 / 950DT, TP/DP/PP/PCP/DCP/EP)
- minimal launch command, config flags, and full error traceback / operator error code

## Common Ascend triage boundaries

- **Accuracy / numerical divergence** (e.g. quantization bias/scale handling, MLA PrologV3, RoPE, fused attention): classify as `impact:accuracy` and high priority (`P0`/`P1`) when reproducible on a supported model/default path.
- **Operator / tiling / ACLGraph failures** (e.g. `aclnn*` errors, `EZ1008`, error `561`, graph capture mismatch): classify as `impact:crash-hang`, check `vllm_ascend/ops/`, `vllm_ascend/attention/`, and `vllm_ascend/worker/model_runner*.py`.
- **KV cache / P/D disaggregation / HCCL failures** (e.g. `AscendStoreConnector`, `MooncakeHybridConnector`, `TransferEngine`, `InitTransManager`): classify as `impact:oom-kv` or `impact:crash-hang`, and flag `merge-risk: 🚨 distributed-pd` on PRs.
- **Upstream boundary**: distinguish bugs caused by `vllm-ascend` adapter code from pure upstream `vllm-project/vllm` or closed-source CANN driver defects.
