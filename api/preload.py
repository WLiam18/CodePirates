"""Fetch the public model and tokenizer before serving candidates."""
from huggingface_hub import hf_hub_download
from .intelligence import MODEL, laya_agent

if MODEL.startswith("openai/gpt-oss"):
    hf_hub_download("openai/gpt-oss-20b", "tokenizer.json")
laya_agent()
