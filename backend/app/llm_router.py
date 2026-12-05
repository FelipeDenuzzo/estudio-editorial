import os
import json
import re
import logging
from pathlib import Path
from typing import Dict, Any, Optional, List
import httpx

from google import genai
from google.genai import types

logger = logging.getLogger("acervo.llm_router")

AI_CONFIG_PATH = Path(os.path.expanduser("~/.acervo-editorial/ai_config.json"))

def get_ai_config() -> Dict[str, Any]:
    """Retorna as configurações de modelos e chaves de IA (Gemini, Claude, Perplexity)."""
    default_config = {
        "default_text_provider": "gemini",
        "anthropic_api_key": os.environ.get("ANTHROPIC_API_KEY", ""),
        "perplexity_api_key": os.environ.get("PERPLEXITY_API_KEY", ""),
        "gemini_model": "gemini-2.5-flash",
        "claude_model": "claude-3-5-sonnet-20241022",
        "perplexity_model": "sonar-pro"
    }

    if AI_CONFIG_PATH.exists():
        try:
            with open(AI_CONFIG_PATH, "r", encoding="utf-8") as f:
                saved = json.load(f)
                default_config.update(saved)
        except Exception as e:
            logger.warning(f"Erro ao ler ai_config.json: {e}")

    return default_config

def save_ai_config(
    default_text_provider: Optional[str] = None,
    anthropic_api_key: Optional[str] = None,
    perplexity_api_key: Optional[str] = None
) -> Dict[str, Any]:
    """Salva as configurações de provedor e chaves de IA."""
    AI_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    cfg = get_ai_config()

    if default_text_provider:
        cfg["default_text_provider"] = default_text_provider.lower().strip()
    if anthropic_api_key is not None:
        cfg["anthropic_api_key"] = anthropic_api_key.strip()
    if perplexity_api_key is not None:
        cfg["perplexity_api_key"] = perplexity_api_key.strip()

    with open(AI_CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)

    logger.info("Configurações de IA salvas com sucesso.")
    return cfg

class LLMRouter:
    """Roteador inteligente para geração de textos e roteiros entre Gemini, Claude e Perplexity."""

    def __init__(self, project: str = "media-eng", location: str = "us-central1"):
        self.project = project
        self.location = location
        self._gemini_client: Optional[genai.Client] = None

    def _get_gemini_client(self) -> genai.Client:
        if not self._gemini_client:
            self._gemini_client = genai.Client(vertexai=True, project=self.project, location=self.location)
        return self._gemini_client

    def get_providers_status(self) -> Dict[str, Any]:
        """Informa quais provedores estão prontos para uso."""
        cfg = get_ai_config()
        return {
            "gemini": {
                "available": True,
                "model": cfg.get("gemini_model", "gemini-2.5-flash"),
                "description": "Google Gemini 2.5 Flash no Vertex AI (Nativo, rápido e multimodal)"
            },
            "claude": {
                "available": bool(cfg.get("anthropic_api_key")),
                "model": cfg.get("claude_model", "claude-3-5-sonnet-20241022"),
                "description": "Anthropic Claude 3.5 Sonnet (Excelente estilo literário autoral e roteiro)"
            },
            "perplexity": {
                "available": bool(cfg.get("perplexity_api_key")),
                "model": cfg.get("perplexity_model", "sonar-pro"),
                "description": "Perplexity Sonar Pro (Com busca em tempo real e raciocínio profundo)"
            },
            "active_default": cfg.get("default_text_provider", "gemini")
        }

    def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        provider: Optional[str] = None,
        temperature: float = 0.3
    ) -> Dict[str, Any]:
        """Gera texto utilizando o provedor escolhido (gemini, claude, perplexity)."""
        cfg = get_ai_config()
        chosen = (provider or cfg.get("default_text_provider", "gemini")).lower().strip()

        if chosen == "claude" and not cfg.get("anthropic_api_key"):
            logger.info("Chave Anthropic não configurada; roteando para Perplexity Sonar Pro.")
            chosen = "perplexity"

        if chosen == "claude":
            return self._call_claude(prompt, system_instruction, cfg, temperature)
        elif chosen == "perplexity":
            return self._call_perplexity(prompt, system_instruction, cfg, temperature)
        else:
            return self._call_gemini(prompt, system_instruction, cfg, temperature)

    def generate_json(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        provider: Optional[str] = None,
        temperature: float = 0.2
    ) -> Dict[str, Any]:
        """Gera resposta estritamente estruturada em JSON."""
        res = self.generate_text(prompt, system_instruction, provider=provider, temperature=temperature)
        raw_text = res.get("text", "")

        # Extrai bloco json se vier com markdown ```json ... ```
        m = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", raw_text)
        cleaned = m.group(1).strip() if m else raw_text.strip()

        try:
            parsed = json.loads(cleaned)
            return {
                "success": True,
                "data": parsed,
                "provider": res.get("provider"),
                "model": res.get("model")
            }
        except Exception as e_json:
            logger.warning(f"Erro ao decodificar JSON do modelo {res.get('provider')}: {e_json}")
            return {
                "success": False,
                "raw_text": raw_text,
                "error": str(e_json),
                "provider": res.get("provider"),
                "model": res.get("model")
            }

    def _call_gemini(self, prompt: str, system_instruction: Optional[str], cfg: Dict[str, Any], temperature: float) -> Dict[str, Any]:
        client = self._get_gemini_client()
        model = cfg.get("gemini_model", "gemini-2.5-flash")

        config_params: Dict[str, Any] = {"temperature": temperature}
        if system_instruction:
            config_params["system_instruction"] = system_instruction

        resp = client.models.generate_content(
            model=model,
            contents=[prompt],
            config=types.GenerateContentConfig(**config_params)
        )
        return {
            "text": resp.text,
            "provider": "gemini",
            "model": model
        }

    def _call_claude(self, prompt: str, system_instruction: Optional[str], cfg: Dict[str, Any], temperature: float) -> Dict[str, Any]:
        api_key = cfg.get("anthropic_api_key", "").strip()
        model = cfg.get("claude_model", "claude-3-5-sonnet-20241022")

        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "content-type": "application/json"
        }
        payload = {
            "model": model,
            "max_tokens": 4096,
            "temperature": temperature,
            "messages": [{"role": "user", "content": prompt}]
        }
        if system_instruction:
            payload["system"] = system_instruction

        with httpx.Client(timeout=45.0) as client:
            resp = client.post("https://api.anthropic.com/v1/messages", headers=headers, json=payload)
            if resp.status_code != 200:
                raise ValueError(f"Erro Anthropic API ({resp.status_code}): {resp.text}")
            data = resp.json()
            blocks = data.get("content", [])
            text = "".join([b.get("text", "") for b in blocks if b.get("type") == "text"])
            return {
                "text": text,
                "provider": "claude",
                "model": model
            }

    def _call_perplexity(self, prompt: str, system_instruction: Optional[str], cfg: Dict[str, Any], temperature: float) -> Dict[str, Any]:
        api_key = cfg.get("perplexity_api_key", "").strip()
        model = cfg.get("perplexity_model", "sonar-pro")

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }
        messages = []
        if system_instruction:
            messages.append({"role": "system", "content": system_instruction})
        messages.append({"role": "user", "content": prompt})

        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature
        }

        with httpx.Client(timeout=45.0) as client:
            resp = client.post("https://api.perplexity.ai/chat/completions", headers=headers, json=payload)
            if resp.status_code != 200:
                raise ValueError(f"Erro Perplexity API ({resp.status_code}): {resp.text}")
            data = resp.json()
            choices = data.get("choices", [])
            text = choices[0].get("message", {}).get("content", "") if choices else ""
            return {
                "text": text,
                "provider": "perplexity",
                "model": model
            }

llm_router = LLMRouter()
