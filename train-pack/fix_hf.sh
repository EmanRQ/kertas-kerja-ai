#!/bin/bash
# FIX STORAGE HF: buang repos v3 lapuk (dah ditindih v4) -> upload v4 (1 fp16 repo + 1 gguf repo)
set -e
export HF_TOKEN="$(cat /workspace/.hf_token)"
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
# repos lapuk (semua telah ditindih versi v4 di disk instance):
for repo in ["EmanRQ/actigen-model", "EmanRQ/actigen-model-fp16", "EmanRQ/actigen-model-gguf"]:
    try:
        api.delete_repo(repo, repo_type="model")
        print("DIPADAM:", repo, flush=True)
    except Exception as e:
        print("langkau:", repo, str(e)[:60], flush=True)
EOF
ls -la /workspace/merged-v4/ | head -3
ls -la /workspace/actigen-q4_k_m.gguf
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-model-fp16", repo_type="model", private=True, exist_ok=True)
api.upload_folder(folder_path="/workspace/merged-v4", repo_id="EmanRQ/actigen-model-fp16", repo_type="model")
print("FP16_V4_PUSH_OK", flush=True)
EOF
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-model-gguf", repo_type="model", private=True, exist_ok=True)
api.upload_file(path_or_fileobj="/workspace/actigen-q4_k_m.gguf", path_in_repo="actigen-q4_k_m.gguf",
                repo_id="EmanRQ/actigen-model-gguf", repo_type="model")
print("GGUF_V4_PUSH_OK", flush=True)
EOF
echo "FIX_HF_SIAP"
