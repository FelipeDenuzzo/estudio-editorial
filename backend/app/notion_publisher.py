import os
import re
import json
import shutil
import sqlite3
import urllib.parse
import logging
from pathlib import Path
from typing import Dict, Any, Optional, List, Tuple
import httpx

logger = logging.getLogger("acervo.notion")

CONFIG_PATH = Path(os.path.expanduser("~/.acervo-editorial/notion_config.json"))

# Caminho nativo do Google Drive for Desktop detectado no macOS
DEFAULT_GDRIVE_DIR = Path(
    os.path.expanduser(
        "~/Library/CloudStorage/GoogleDrive-felipedenuzzo@gmail.com/Meu Drive/CONTEÚDOS - DNZZ/Conteudo final"
    )
)

def extract_notion_database_id(raw: Optional[str]) -> str:
    """Extrai o ID canônico de 32 caracteres do Notion a partir de um ID puro ou link completo."""
    if not raw:
        return ""
    text = str(raw).strip().split("?")[0].rstrip("/")
    m = re.search(r"([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})|([0-9a-fA-F]{32})", text)
    if m:
        val = m.group(1) or m.group(2)
        return val.replace("-", "").lower()
    return text.split("/")[-1].replace("-", "")

def get_notion_config() -> Dict[str, Any]:
    """Retorna as configurações do Notion e Google Drive."""
    config = {
        "token": os.environ.get("NOTION_TOKEN") or os.environ.get("NOTION_API_KEY") or "",
        "database_id": os.environ.get("NOTION_DATABASE_ID") or "",
        "gdrive_path": str(DEFAULT_GDRIVE_DIR) if DEFAULT_GDRIVE_DIR.exists() else "",
        "auto_sync_gdrive": True,
        "is_configured": False
    }

    if CONFIG_PATH.exists():
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                saved = json.load(f)
                config.update(saved)
        except Exception as e:
            logger.warning(f"Erro ao ler notion_config.json: {e}")

    config["database_id"] = extract_notion_database_id(config.get("database_id"))
    config["is_configured"] = bool(config.get("token") and config.get("database_id"))
    return config

def save_notion_config(token: str, database_id: str, gdrive_path: Optional[str] = None, auto_sync_gdrive: bool = True) -> Dict[str, Any]:
    """Salva as configurações do Notion e Google Drive em arquivo local."""
    CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    
    clean_db_id = extract_notion_database_id(database_id)
    existing = get_notion_config()
    
    tok_to_save = (token or "").strip()
    if tok_to_save == "KEEP_EXISTING" or not tok_to_save:
        tok_to_save = existing.get("token", "")

    config = {
        "token": tok_to_save,
        "database_id": clean_db_id,
        "gdrive_path": gdrive_path.strip() if gdrive_path else (str(DEFAULT_GDRIVE_DIR) if DEFAULT_GDRIVE_DIR.exists() else ""),
        "auto_sync_gdrive": auto_sync_gdrive
    }

    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2)

    logger.info("Configurações do Notion atualizadas com sucesso.")
    return get_notion_config()

def resolve_notion_database(client: httpx.Client, headers: dict, raw_id: str) -> Tuple[Optional[str], Optional[dict]]:
    """
    Localiza o Database ID correspondente no Notion:
    1. Tenta acessar diretamente /v1/databases/{clean_id}
    2. Se falhar (400 ou 404), pesquisa no workspace Notion os bancos autorizados e
       detecta se algum possui parent.block_id ou parent.page_id igual ao ID informado (ex: página Conteúdos).
    3. Seleciona o banco correto pontuando campos de publicação (Status, URL, Produto, Nome).
    """
    clean_id = extract_notion_database_id(raw_id)
    if not clean_id:
        return None, None

    # 1. Consulta direta
    try:
        r = client.get(f"https://api.notion.com/v1/databases/{clean_id}", headers=headers)
        if r.status_code == 200:
            return clean_id, r.json()
    except Exception as e:
        logger.warning(f"Erro ao consultar database {clean_id}: {e}")

    # 2. Pesquisa de bancos autorizados conectados à integração
    try:
        sr = client.post(
            "https://api.notion.com/v1/search",
            headers=headers,
            json={"filter": {"value": "database", "property": "object"}, "page_size": 25}
        )
        if sr.status_code == 200:
            results = sr.json().get("results", [])
            candidates = []
            for db in results:
                parent = db.get("parent", {})
                p_id = (parent.get("page_id") or parent.get("block_id") or "").replace("-", "").lower()
                if p_id == clean_id.lower():
                    candidates.append(db)

            if candidates:
                def score_db(d):
                    p_keys = [k.lower() for k in d.get("properties", {}).keys()]
                    score = 0
                    if any("status" in k for k in p_keys): score += 3
                    if any("url" in k for k in p_keys): score += 3
                    if any("produto" in k for k in p_keys): score += 2
                    if any("tipo" in k for k in p_keys): score += 1
                    t_str = "".join([t.get("plain_text", "") for t in d.get("title", [])]).lower()
                    if "público" in t_str or "publico" in t_str or "temas" in t_str: score -= 2
                    return score

                candidates.sort(key=score_db, reverse=True)
                chosen = candidates[0]
                return chosen.get("id", "").replace("-", ""), chosen

            # Se só houver 1 database acessível, usa ele como fallback
            if len(results) == 1:
                single = results[0]
                return single.get("id", "").replace("-", ""), single
    except Exception as e_s:
        logger.warning(f"Erro ao pesquisar bancos de dados acessíveis: {e_s}")

    return None, None

def prepare_instagram_feed_image(src_path: str, dest_path: str) -> bool:
    """
    Formata e exporta a imagem de entrada para publicação de feed no Instagram:
    - Converte cores para RGB (sRGB compatível com Instagram).
    - Preserva resolução máxima com 1080px de largura.
    - Se proporção for quadrada (~1:1): salva como 1080x1080.
    - Se proporção for retrato vertical 4:5 (~0.8): salva como 1080x1350.
    - Se outra proporção: ajusta proporcionalmente sem distorções (fit centralizado).
    - Salva em altíssima qualidade JPEG (quality=95, optimize=True).
    """
    try:
        from PIL import Image, ImageOps
        with Image.open(src_path) as img:
            img = ImageOps.exif_transpose(img)

            # Converte para RGB sem canal alfa
            if img.mode in ("RGBA", "LA"):
                bg = Image.new("RGB", img.size, (15, 23, 42))
                bg.paste(img, mask=img.split()[-1])
                img = bg
            elif img.mode != "RGB":
                img = img.convert("RGB")

            w, h = img.size
            ratio = w / float(h)

            if 0.92 <= ratio <= 1.08:
                img_out = img.resize((1080, 1080), Image.Resampling.LANCZOS)
            elif 0.75 <= ratio <= 0.85:
                img_out = img.resize((1080, 1350), Image.Resampling.LANCZOS)
            elif ratio < 0.75:
                img_out = ImageOps.fit(img, (1080, 1350), method=Image.Resampling.LANCZOS)
            else:
                img_out = ImageOps.fit(img, (1080, 1080), method=Image.Resampling.LANCZOS)

            dest_p = Path(dest_path)
            dest_p.parent.mkdir(parents=True, exist_ok=True)
            img_out.save(dest_p, "JPEG", quality=95, optimize=True)
            logger.info(f"Foto formatada para Feed do Instagram (1080px): {dest_path}")
            return True
    except Exception as e:
        logger.error(f"Erro ao formatar imagem para Instagram ({src_path}): {e}")
        try:
            shutil.copy2(src_path, dest_path)
            return True
        except Exception:
            return False

def test_notion_connection(token: Optional[str] = None, database_id: Optional[str] = None) -> Dict[str, Any]:
    """Valida a conexão com a API oficial do Notion e verifica permissões no Banco de Dados."""
    cfg = get_notion_config()
    
    raw_tok = (token or "").strip()
    if raw_tok == "KEEP_EXISTING" or not raw_tok:
        tok = cfg.get("token", "").strip()
    else:
        tok = raw_tok

    raw_db = (database_id or "").strip()
    if not raw_db:
        raw_db = cfg.get("database_id", "").strip()

    db_id = extract_notion_database_id(raw_db)

    if not tok:
        return {
            "success": False,
            "detail": "Token de integração do Notion não fornecido. Cole o seu Internal Integration Secret (começa com secret_ ou ntn_)."
        }
    if not db_id:
        return {
            "success": False,
            "detail": "Database ID do Notion não fornecido. Cole o link ou ID de 32 caracteres do seu banco de dados."
        }

    headers = {
        "Authorization": f"Bearer {tok}",
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json"
    }

    try:
        with httpx.Client(timeout=12.0) as client:
            # 1. Tenta resolver via resolução inteligente (direto ou filho de página)
            resolved_id, resolved_info = resolve_notion_database(client, headers, db_id)
            if resolved_id and resolved_info:
                title_parts = resolved_info.get("title", [])
                title_text = "".join([p.get("plain_text", "") for p in title_parts]) or "Banco de Dados de Conteúdos"
                properties = list(resolved_info.get("properties", {}).keys())
                return {
                    "success": True,
                    "database_name": title_text,
                    "database_id": resolved_id,
                    "properties_detected": properties,
                    "gdrive_detected": DEFAULT_GDRIVE_DIR.exists(),
                    "gdrive_path": str(DEFAULT_GDRIVE_DIR),
                    "note": f"Banco de dados '{title_text}' localizado e validado com sucesso!" if resolved_id != db_id else None
                }

            # 2. Caso direto simples
            resp = client.get(f"https://api.notion.com/v1/databases/{db_id}", headers=headers)
            if resp.status_code == 200:
                data = resp.json()
                title_parts = data.get("title", [])
                title_text = "".join([p.get("plain_text", "") for p in title_parts]) or "Banco de Dados sem Título"
                properties = list(data.get("properties", {}).keys())

                return {
                    "success": True,
                    "database_name": title_text,
                    "database_id": db_id,
                    "properties_detected": properties,
                    "gdrive_detected": DEFAULT_GDRIVE_DIR.exists(),
                    "gdrive_path": str(DEFAULT_GDRIVE_DIR)
                }

            # Caso o ID fornecido seja de uma Página e não diretamente de um Banco de Dados
            elif resp.status_code in (400, 404):
                found_db_id = None
                found_db_title = None

                # 1. Verifica se há um banco de dados inline nos blocos dessa página
                try:
                    blocks_resp = client.get(
                        f"https://api.notion.com/v1/blocks/{db_id}/children?page_size=100",
                        headers=headers
                    )
                    if blocks_resp.status_code == 200:
                        blocks_data = blocks_resp.json()
                        child_dbs = [
                            b for b in blocks_data.get("results", [])
                            if b.get("type") == "child_database"
                        ]
                        if child_dbs:
                            actual_db = child_dbs[0]
                            found_db_id = actual_db.get("id", "").replace("-", "")
                            found_db_title = actual_db.get("child_database", {}).get("title") or "Banco de Dados Inline"
                except Exception as e_block:
                    logger.warning(f"Erro ao verificar blocos da página {db_id}: {e_block}")

                # 2. Se não encontrou banco inline, pesquisa bancos de dados autorizados no workspace
                if not found_db_id:
                    try:
                        search_resp = client.post(
                            "https://api.notion.com/v1/search",
                            headers=headers,
                            json={"filter": {"value": "database", "property": "object"}, "page_size": 5}
                        )
                        if search_resp.status_code == 200:
                            s_data = search_resp.json()
                            results = s_data.get("results", [])
                            if len(results) == 1:
                                single_db = results[0]
                                found_db_id = single_db.get("id", "").replace("-", "")
                                t_parts = single_db.get("title", [])
                                found_db_title = "".join([p.get("plain_text", "") for p in t_parts]) or "Banco de Dados Conectado"
                    except Exception as e_srch:
                        logger.warning(f"Erro ao pesquisar bancos de dados acessíveis: {e_srch}")

                # Se encontrou um banco de dados correspondente:
                if found_db_id:
                    db_check = client.get(f"https://api.notion.com/v1/databases/{found_db_id}", headers=headers)
                    if db_check.status_code == 200:
                        db_data = db_check.json()
                        title_parts = db_data.get("title", [])
                        real_title = "".join([p.get("plain_text", "") for p in title_parts]) or found_db_title
                        properties = list(db_data.get("properties", {}).keys())
                        return {
                            "success": True,
                            "database_name": real_title,
                            "database_id": found_db_id,
                            "properties_detected": properties,
                            "gdrive_detected": DEFAULT_GDRIVE_DIR.exists(),
                            "gdrive_path": str(DEFAULT_GDRIVE_DIR),
                            "auto_resolved": True,
                            "note": f"O link informado era da página, mas o banco de dados '{real_title}' foi localizado e conectado com sucesso!"
                        }

                # 3. Se não há banco de dados, busca o título da página para dar instruções claras
                page_title = "Página do Notion"
                is_valid_page = False
                try:
                    page_resp = client.get(f"https://api.notion.com/v1/pages/{db_id}", headers=headers)
                    if page_resp.status_code == 200:
                        is_valid_page = True
                        p_data = page_resp.json()
                        for p_val in p_data.get("properties", {}).values():
                            if p_val.get("type") == "title":
                                page_title = "".join([t.get("plain_text", "") for t in p_val.get("title", [])]) or page_title
                                break
                except Exception:
                    pass

                # Se o usuário conectou uma página válida e quer usá-la como destino de publicações:
                if is_valid_page:
                    return {
                        "success": True,
                        "database_name": f"{page_title} (Página)",
                        "database_id": db_id,
                        "is_page": True,
                        "properties_detected": ["Título", "Legenda / Copy", "Google Drive"],
                        "gdrive_detected": DEFAULT_GDRIVE_DIR.exists(),
                        "gdrive_path": str(DEFAULT_GDRIVE_DIR),
                        "note": f"Página '{page_title}' conectada com sucesso! As publicações serão criadas como sub-páginas organizadas."
                    }

                return {
                    "success": False,
                    "detail": (
                        f"O link informado pertence a uma página do Notion ('{page_title}') e não a um Banco de Dados/Tabela.\n\n"
                        "💡 Como obter o link correto do seu Banco de Dados no Notion:\n"
                        "1. Abra seu Notion e vá até a tabela/quadro de conteúdos;\n"
                        "2. Clique no menu '...' no canto da visualização da tabela e selecione 'Copiar link da visualização' (Copy link to view) ou 'Abrir como página inteira';\n"
                        "3. Cole esse novo link aqui no campo 'ID do Banco de Dados'."
                    )
                }

            elif resp.status_code == 404:
                return {
                    "success": False,
                    "detail": "Banco de dados não encontrado ou a Integração não foi adicionada a ele. Lembre-se de clicar em '...' no Notion -> 'Connections' (Conexões) -> Adicionar sua integração."
                }
            elif resp.status_code == 401:
                return {"success": False, "detail": "Token do Notion inválido ou sem autorização (HTTP 401). Verifique se copiou a chave completa."}
            else:
                return {"success": False, "detail": f"Erro do Notion ({resp.status_code}): {resp.text}"}
    except Exception as e:
        logger.error(f"Erro ao testar Notion: {e}")
        return {"success": False, "detail": f"Falha de comunicação: {str(e)}"}

def clean_editorial_title(raw_title: Optional[str], parent_theme: Optional[str] = None) -> str:
    """
    Limpa e formata o título editorial do corte/tema para uso na pasta do Drive e Notion.
    Remove tags de câmera (IMG_..., DSC_...), extensões e carimbos de tempo.
    """
    if not raw_title:
        return parent_theme or "Corte Editorial DNZZ"

    t = str(raw_title).strip()
    # Remove extensões
    t = re.sub(r"\.(mp4|mov|avi|png|jpg|jpeg|webm|srt)$", "", t, flags=re.IGNORECASE)

    # Remove padrões de timestamp e trechos técnicos
    t = re.sub(r"_\d+m\d+s_a_\d+m\d+s.*", "", t, flags=re.IGNORECASE)
    t = re.sub(r"_seg\d+_a_seg\d+.*", "", t, flags=re.IGNORECASE)
    t = re.sub(r"__tema_tema_\d+.*", "", t, flags=re.IGNORECASE)
    t = re.sub(r"\bseg\d+\s*a\s*seg\d+\b", "", t, flags=re.IGNORECASE)

    # Remove prefixos técnicos de arquivo de câmera
    t = re.sub(r"^(IMG|DSC|VID|FD|DC)[\w\.\-]+?[_\s]+", "", t, flags=re.IGNORECASE)
    t = re.sub(r"-\s*quadrado\(\d+\)", "-", t, flags=re.IGNORECASE)

    # Substitui underlines por espaços e limpa múltiplos espaços
    t = t.replace("_", " ")
    t = re.sub(r"\s+", " ", t).strip(" -_")

    if not t or len(t) < 3:
        if parent_theme:
            return clean_editorial_title(parent_theme)
        return "Corte Editorial DNZZ"

    return t[0].upper() + t[1:]

PARENT_CONTEUDO_FINAL_CLOUD_ID = "1GMjhfRuzkSx_tLecvaXXbZQHfgAlg1aK"

def resolve_gdrive_cloud_info(folder_name: str) -> Dict[str, Any]:
    """
    Localiza os IDs do Google Drive na nuvem a partir do banco de dados local do DriveFS:
    - Retorna o URL direto da pasta no Google Drive: https://drive.google.com/drive/folders/{cloud_id}
    - Retorna os URLs diretos de visualização de cada arquivo filho.
    - Se a subpasta ainda não tiver cloud_id, retorna a pasta pai 'Conteudo final'.
    """
    fallback_parent_url = f"https://drive.google.com/drive/folders/{PARENT_CONTEUDO_FINAL_CLOUD_ID}"
    result: Dict[str, Any] = {
        "folder_url": fallback_parent_url,
        "files": {},
        "is_direct_folder": False
    }

    try:
        drive_dbs = list(Path.home().glob("Library/Application Support/Google/DriveFS/*/metadata_sqlite_db"))
        for db_path in drive_dbs:
            conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
            conn.row_factory = sqlite3.Row

            import unicodedata
            name_nfc = unicodedata.normalize("NFC", folder_name)
            name_nfd = unicodedata.normalize("NFD", folder_name)
            folder_row = conn.execute(
                "SELECT i.stable_id, s.cloud_id, i.local_title FROM items i JOIN stable_ids s ON i.stable_id = s.stable_id WHERE (i.local_title = ? OR i.local_title = ?) AND i.is_folder = 1 LIMIT 1",
                (name_nfc, name_nfd)
            ).fetchone()

            if not folder_row:
                folder_row = conn.execute(
                    "SELECT i.stable_id, s.cloud_id, i.local_title FROM items i JOIN stable_ids s ON i.stable_id = s.stable_id WHERE (i.local_title LIKE ? OR i.local_title LIKE ?) AND i.is_folder = 1 LIMIT 1",
                    (f"%{name_nfc}%", f"%{name_nfd}%")
                ).fetchone()

            if folder_row:
                f_sid = folder_row["stable_id"]
                f_cid = folder_row["cloud_id"]
                if f_cid:
                    result["folder_url"] = f"https://drive.google.com/drive/folders/{f_cid}"
                    result["is_direct_folder"] = True

                children = conn.execute(
                    "SELECT i.local_title, s.cloud_id FROM stable_parents sp JOIN items i ON sp.item_stable_id = i.stable_id JOIN stable_ids s ON i.stable_id = s.stable_id WHERE sp.parent_stable_id = ?",
                    (f_sid,)
                ).fetchall()

                for c in children:
                    if c["cloud_id"]:
                        result["files"][c["local_title"]] = f"https://drive.google.com/file/d/{c['cloud_id']}/view"

                conn.close()
                return result

            conn.close()
    except Exception as e:
        logger.warning(f"Erro ao consultar DriveFS para {folder_name}: {e}")

    return result

def _upload_files_via_drive_api(folder_name: str, file_paths: List[str]) -> Optional[Dict[str, Any]]:
    """
    Cria/localiza a subpasta temática dentro de PARENT_CONTEUDO_FINAL_CLOUD_ID via Google Drive API v3
    e faz o upload dos arquivos diretamente na nuvem, retornando o URL exato da pasta na hora.
    Retorna None caso as credenciais ADC não tenham escopo 'drive' ou ocorra falha de rede.
    """
    try:
        import google.auth
        from google.auth.transport.requests import Request
        import mimetypes

        creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/drive"])
        creds.refresh(Request())
        if not creds.token:
            return None

        headers = {"Authorization": f"Bearer {creds.token}"}
        with httpx.Client(timeout=60.0) as client:
            # 1. Verifica se a subpasta já existe dentro de Conteudo final
            escaped_name = folder_name.replace("'", "\\'")
            q = (
                f"name = '{escaped_name}' and "
                f"'{PARENT_CONTEUDO_FINAL_CLOUD_ID}' in parents and "
                f"mimeType = 'application/vnd.google-apps.folder' and trashed = false"
            )
            search_resp = client.get(
                "https://www.googleapis.com/drive/v3/files",
                headers=headers,
                params={"q": q, "fields": "files(id,name)"},
            )
            if search_resp.status_code == 403:
                logger.info("ADC sem escopo 'drive' para Drive API direta; usando fallback DriveFS local.")
                return None
            if search_resp.status_code != 200:
                logger.warning(f"Falha ao buscar pasta no Drive API ({search_resp.status_code}): {search_resp.text}")
                return None

            files_found = search_resp.json().get("files", [])
            if files_found:
                folder_id = files_found[0]["id"]
            else:
                create_resp = client.post(
                    "https://www.googleapis.com/drive/v3/files",
                    headers={**headers, "Content-Type": "application/json"},
                    json={
                        "name": folder_name,
                        "mimeType": "application/vnd.google-apps.folder",
                        "parents": [PARENT_CONTEUDO_FINAL_CLOUD_ID],
                    },
                )
                if create_resp.status_code not in (200, 201):
                    logger.warning(f"Falha ao criar pasta no Drive API ({create_resp.status_code}): {create_resp.text}")
                    return None
                folder_id = create_resp.json()["id"]

            # 2. Faz upload de cada arquivo para a subpasta
            uploaded_links: Dict[str, str] = {}
            for fp in file_paths:
                p = Path(fp)
                if not p.exists():
                    continue
                mime_type, _ = mimetypes.guess_type(str(p))
                mime_type = mime_type or "application/octet-stream"
                is_plain_txt = p.suffix.lower() == ".txt"
                meta_obj = {"name": p.stem if is_plain_txt else p.name, "parents": [folder_id]}
                if is_plain_txt:
                    meta_obj["mimeType"] = "application/vnd.google-apps.document"
                    mime_type = "text/plain; charset=UTF-8"
                metadata = json.dumps(meta_obj).encode("utf-8")
                file_bytes = p.read_bytes()

                boundary = "===DNZZDriveBoundary==="
                body = (
                    f"--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".encode("utf-8")
                    + metadata
                    + f"\r\n--{boundary}\r\nContent-Type: {mime_type}\r\n\r\n".encode("utf-8")
                    + file_bytes
                    + f"\r\n--{boundary}--\r\n".encode("utf-8")
                )
                up_resp = client.post(
                    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name",
                    headers={**headers, "Content-Type": f"multipart/related; boundary={boundary}"},
                    content=body,
                )
                if up_resp.status_code in (200, 201):
                    fid = up_resp.json().get("id")
                    if fid:
                        uploaded_links[p.name] = (
                            f"https://docs.google.com/document/d/{fid}/edit"
                            if is_plain_txt
                            else f"https://drive.google.com/file/d/{fid}/view"
                        )

            return {
                "folder_id": folder_id,
                "folder_url": f"https://drive.google.com/drive/folders/{folder_id}",
                "files": uploaded_links,
                "is_direct_folder": True,
            }
    except Exception as e:
        logger.warning(f"Fallback DriveFS: Drive API direta indisponível ({e})")
        return None


def copy_files_to_gdrive(
    video_path: Optional[str],
    srt_path: Optional[str],
    cover_path: Optional[str],
    cut_title: str,
    parent_theme: Optional[str] = None,
    caption_text: Optional[str] = None,
    image_path: Optional[str] = None
) -> Dict[str, Any]:
    """
    Copia e organiza os arquivos gerados (vídeo, legenda, foto para post Instagram, capa e texto de copy)
    para uma pasta temática no Google Drive.
    Garante que a pasta e os arquivos levem o mesmo título editorial do tema.
    """
    cfg = get_notion_config()
    target_base = Path(cfg.get("gdrive_path", str(DEFAULT_GDRIVE_DIR)))

    if not target_base.exists():
        try:
            target_base.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            logger.warning(f"Não foi possível criar pasta do Google Drive {target_base}: {e}")
            return {"synced": False, "detail": f"Pasta do Google Drive não acessível: {e}"}

    # 1. Determina o título editorial limpo do corte/tema
    clean_title = clean_editorial_title(cut_title, parent_theme=parent_theme)

    # 2. Sanitiza o nome para o sistema de arquivos
    safe_name = re.sub(r'[\/\\:\*\?\"<>\|]', ' - ', clean_title)
    safe_name = re.sub(r'\s+', ' ', safe_name).strip(' -_') or "Corte Editorial DNZZ"

    # Cria a pasta referente ao tema no Google Drive
    cut_folder = target_base / safe_name
    cut_folder.mkdir(parents=True, exist_ok=True)

    copied_files = []

    # 3. Copia e renomeia o Vídeo MP4 com o título do tema
    if video_path and os.path.exists(video_path):
        v_ext = Path(video_path).suffix or ".mp4"
        v_dest = cut_folder / f"{safe_name}{v_ext}"
        shutil.copy2(video_path, v_dest)
        copied_files.append(str(v_dest))

    # 4. Formata e exporta a Foto para Post de Feed do Instagram (1:1 / 4:5 em 1080px)
    formatted_photo_name = None
    if image_path and os.path.exists(image_path):
        img_dest = cut_folder / f"{safe_name} - Foto Post Instagram.jpg"
        ok_img = prepare_instagram_feed_image(image_path, str(img_dest))
        if ok_img:
            copied_files.append(str(img_dest))
            formatted_photo_name = img_dest.name

    # 5. Copia e renomeia a Legenda SRT com o mesmo título do tema
    if srt_path and os.path.exists(srt_path):
        s_dest = cut_folder / f"{safe_name}.srt"
        shutil.copy2(srt_path, s_dest)
        copied_files.append(str(s_dest))

    # 6. Copia e renomeia a Capa PNG com o título do tema (se for diferente da foto)
    if cover_path and os.path.exists(cover_path) and cover_path != image_path:
        c_ext = Path(cover_path).suffix or ".png"
        c_dest = cut_folder / f"{safe_name} - Capa{c_ext}"
        shutil.copy2(cover_path, c_dest)
        copied_files.append(str(c_dest))

    # 7. Salva arquivo de texto formatado (.txt) com a Legenda e Copy pronta para postar
    if caption_text:
        txt_dest = cut_folder / f"{safe_name} - Legenda e Copy.txt"
        header_blocks = [
            "=" * 50,
            f"TÍTULO DO CONTEÚDO: {clean_title}"
        ]
        if formatted_photo_name and video_path:
            header_blocks.append("FORMATO DUPLO: Foto Feed (Instagram) e Vídeo Reels (9:16)")
            header_blocks.append("💡 Foto e vídeo salvos separadamente para você decidir se posta a foto ou o vídeo!")
        header_blocks.append("=" * 50)

        copy_content = "\n".join(header_blocks) + f"\n\n{caption_text.strip()}\n\n" + "-" * 50 + "\nARQUIVOS ORGANIZADOS NESTA PASTA:\n"
        if formatted_photo_name:
            copy_content += f"- 📸 Imagem para Feed (Instagram): {formatted_photo_name}\n"
        if video_path and os.path.exists(video_path):
            copy_content += f"- 🎬 Vídeo Reels 9:16: {safe_name}{Path(video_path).suffix if video_path else '.mp4'}\n"
        if srt_path and os.path.exists(srt_path):
            copy_content += f"- 📝 Legenda: {safe_name}.srt\n"
        if cover_path and os.path.exists(cover_path) and cover_path != image_path:
            copy_content += f"- 🖼️ Capa: {safe_name} - Capa{Path(cover_path).suffix}\n"
        copy_content += f"- 📄 Texto da Legenda: {safe_name} - Legenda e Copy.txt\n" + "=" * 50 + "\n"

        try:
            txt_dest.write_text(copy_content, encoding="utf-8")
            copied_files.append(str(txt_dest))
        except Exception as e_txt:
            logger.warning(f"Erro ao salvar arquivo de copy txt: {e_txt}")

    logger.info(f"{len(copied_files)} arquivos copiados e renomeados no Google Drive em: {cut_folder}")

    api_cloud = _upload_files_via_drive_api(safe_name, copied_files)

    return {
        "synced": True,
        "folder_path": str(cut_folder),
        "files_copied": copied_files,
        "clean_title": clean_title,
        "folder_name": safe_name,
        "cloud_folder_url": api_cloud["folder_url"] if api_cloud else None,
        "cloud_file_links": api_cloud["files"] if api_cloud else {},
        "is_direct_folder": bool(api_cloud and api_cloud.get("is_direct_folder")),
        "has_photo": bool(formatted_photo_name),
        "photo_path": str(img_dest) if formatted_photo_name else None,
        "photo_filename": formatted_photo_name,
        "video_path": str(v_dest) if (video_path and os.path.exists(video_path)) else None,
        "video_filename": v_dest.name if (video_path and os.path.exists(video_path)) else None,
        "txt_path": str(txt_dest) if caption_text else None,
        "txt_filename": txt_dest.name if caption_text else None,
        "has_video": bool(video_path and os.path.exists(video_path))
    }

def publish_to_notion_and_drive(
    material_id: int,
    db_connection = None,
    cover_image_path: Optional[str] = None,
    caption_copy: Optional[str] = None,
    custom_title: Optional[str] = None,
    image_path: Optional[str] = None
) -> Dict[str, Any]:
    """
    Executa o fluxo completo:
    1. Localiza corte, metadados e arquivos no banco SQLite local.
    2. Copia arquivos para o Google Drive sincronizado do Mac com títulos limpos (incluindo foto formatada para Instagram e vídeo Reels).
    3. Cria a página com copy estruturada no banco de dados do Notion.
    4. Atualiza o registro em derived_materials.
    """
    from backend.app.database import db_manager

    def _execute(conn):
        row = conn.execute(
            """
            SELECT dm.*, f.filename as original_filename, f.file_path as original_file_path
            FROM derived_materials dm
            LEFT JOIN files f ON dm.file_id = f.id
            WHERE dm.id = ?
            """,
            (material_id,)
        ).fetchone()

        if not row:
            raise ValueError(f"Material derivado ID {material_id} não encontrado.")

        row_dict = dict(row)
        caption = caption_copy or row_dict.get("caption_copy") or ""
        video_path = row_dict.get("video_path") or ""
        video_filename = row_dict.get("video_filename") or ""

        # Identifica se há foto de origem (para publicação com imagem no Instagram)
        orig_file_path = image_path or row_dict.get("original_file_path") or ""
        final_image_path = None
        if orig_file_path and os.path.exists(orig_file_path):
            ext = Path(orig_file_path).suffix.lower()
            if ext in (".jpg", ".jpeg", ".png", ".webp", ".heic"):
                final_image_path = orig_file_path

        # Determina o tema de origem e o tema do corte
        raw_cut_title = custom_title or row_dict.get("title") or row_dict.get("theme_title") or "Corte Editorial DNZZ"
        raw_original = row_dict.get("original_filename") or ""

        parent_theme = None
        if raw_original and not re.match(r"^(IMG|DSC|VID|FD|DC)[\w\.\-]+?$", raw_original.split(".")[0], re.IGNORECASE):
            parent_theme = clean_editorial_title(raw_original.rsplit(".", 1)[0])

        final_title = clean_editorial_title(raw_cut_title, parent_theme=parent_theme)

        # Encontra SRT caso exista
        srt_path = row_dict.get("srt_path")
        if not srt_path and video_path:
            potential_srt = video_path.rsplit(".", 1)[0] + ".srt"
            if os.path.exists(potential_srt):
                srt_path = potential_srt

        # Encontra ou recebe a Capa correspondente (somente quando há vídeo ou capa explícita)
        final_cover_path = cover_image_path
        if not final_cover_path and video_path:
            v_parent = Path(video_path).parent
            potential_covers = list(v_parent.glob("CAPA_*.png")) or list(v_parent.glob("*.png"))
            if potential_covers:
                final_cover_path = str(potential_covers[0])

        if not final_cover_path and video_path:
            from backend.app.cutter import DEFAULT_CUTS_DIR
            capas_dir = DEFAULT_CUTS_DIR / "capas"
            if capas_dir.exists():
                potential_covers = list(capas_dir.glob(f"*{row_dict.get('id')}*.png"))
                if potential_covers:
                    final_cover_path = str(potential_covers[0])

        is_photo_only = bool(final_image_path and not video_path)

        # 1. Para vídeo/clipe, copia para o Google Drive (sem duplicar a foto original);
        #    para geração somente de foto, envia apenas o endereço no Finder para o Notion.
        if is_photo_only:
            gdrive_result = {
                "synced": False,
                "clean_title": final_title,
                "folder_name": None,
                "files_copied": [],
            }
        else:
            gdrive_result = copy_files_to_gdrive(
                video_path=video_path,
                srt_path=srt_path,
                cover_path=final_cover_path,
                cut_title=final_title,
                parent_theme=parent_theme,
                caption_text=caption,
                image_path=None
            )

        title = gdrive_result.get("clean_title") or final_title

        # 2. Publica no Notion
        cfg = get_notion_config()
        if not cfg.get("is_configured"):
            return {
                "success": False,
                "detail": "Notion não configurado. Por favor, insira o Token de Integração e o Database ID nas configurações.",
                "gdrive_synced": gdrive_result.get("synced", False),
                "gdrive_folder": gdrive_result.get("folder_path")
            }

        headers = {
            "Authorization": f"Bearer {cfg['token']}",
            "Notion-Version": "2022-06-28",
            "Content-Type": "application/json"
        }

        target_raw = cfg.get('database_id', '')
        with httpx.Client(timeout=15.0) as client:
            resolved_db_id, db_info = resolve_notion_database(client, headers, target_raw)
            is_database = bool(resolved_db_id and db_info)
            target_id = resolved_db_id or extract_notion_database_id(target_raw)

            notion_properties: Dict[str, Any] = {}

            if is_database and db_info:
                props_schema = db_info.get("properties", {})

                # Acha campo de Título (type == 'title')
                title_prop_name = None
                for p_name, p_val in props_schema.items():
                    if p_val.get("type") == "title":
                        title_prop_name = p_name
                        break

                if title_prop_name:
                    notion_properties[title_prop_name] = {
                        "title": [{"text": {"content": title[:2000]}}]
                    }

                # Acha campo de Status (se houver)
                for p_name, p_val in props_schema.items():
                    p_type = p_val.get("type")
                    if p_type == "status":
                        options = p_val.get("status", {}).get("options", [])
                        matched = next((o["name"] for o in options if any(k in o["name"].lower() for k in ("programado", "não iniciada", "nao iniciada", "em andamento", "pronto", "ready", "concluído"))), None)
                        if matched:
                            notion_properties[p_name] = {"status": {"name": matched}}
                        elif options:
                            notion_properties[p_name] = {"status": {"name": options[0]["name"]}}
                        break
                    elif p_type == "select" and any(k in p_name.lower() for k in ("status", "estado", "etapa", "fase")):
                        options = p_val.get("select", {}).get("options", [])
                        matched = next((o["name"] for o in options if any(k in o["name"].lower() for k in ("programado", "não iniciada", "nao iniciada", "em andamento", "pronto", "ready", "concluído"))), None)
                        if matched:
                            notion_properties[p_name] = {"select": {"name": matched}}
                        elif options:
                            notion_properties[p_name] = {"select": {"name": options[0]["name"]}}
                        break

                # URL direta do Google Drive (somente quando sincronizado com o Drive)
                from datetime import datetime
                gdrive_web_url = None
                cloud_info: Dict[str, Any] = {"folder_url": None, "files": {}, "is_direct_folder": False}
                if gdrive_result.get("synced"):
                    folder_name = gdrive_result.get("folder_name") or title or "Corte Editorial DNZZ"
                    if gdrive_result.get("cloud_folder_url"):
                        cloud_info = {
                            "folder_url": gdrive_result["cloud_folder_url"],
                            "files": gdrive_result.get("cloud_file_links", {}) or {},
                            "is_direct_folder": True,
                        }
                    else:
                        cloud_info = resolve_gdrive_cloud_info(folder_name)
                    gdrive_web_url = cloud_info.get("folder_url") or f"https://drive.google.com/drive/folders/{PARENT_CONTEUDO_FINAL_CLOUD_ID}"

                # Acha campo de URL ou Drive (se houver)
                if gdrive_web_url:
                    for p_name, p_val in props_schema.items():
                        if p_val.get("type") == "url" and (not p_name or any(k in p_name.lower() for k in ("drive", "link", "arquivo", "pasta", "video", "url"))):
                            notion_properties[p_name] = {"url": gdrive_web_url}
                            break

                # Mapeia campo de Data de Criação / Data se houver
                today_iso = datetime.now().date().isoformat()
                for p_name, p_val in props_schema.items():
                    if p_val.get("type") == "date" and any(k in p_name.lower() for k in ("criação", "criado", "data", "date", "postagem")):
                        notion_properties[p_name] = {"date": {"start": today_iso}}
                        break

                # Mapeia campo de Produto se houver
                for p_name, p_val in props_schema.items():
                    if p_val.get("type") == "select" and any(k in p_name.lower() for k in ("produto", "projeto", "linha")):
                        options = p_val.get("select", {}).get("options", [])
                        matched = next((o["name"] for o in options if "dnzz" in o["name"].lower()), None)
                        if matched:
                            notion_properties[p_name] = {"select": {"name": matched}}
                        break

                # Mapeia campo de Mídia / Plataforma se houver
                for p_name, p_val in props_schema.items():
                    p_type = p_val.get("type")
                    if any(k in p_name.lower() for k in ("mídia", "midia", "plataforma", "rede", "formato")):
                        if p_type == "multi_select":
                            options = [o["name"] for o in p_val.get("multi_select", {}).get("options", [])]
                            selected = [o for o in options if any(k in o.lower() for k in ("reels", "instagram", "shorts", "feed", "foto", "vídeo", "video"))]
                            if selected:
                                notion_properties[p_name] = {"multi_select": [{"name": s} for s in selected[:2]]}
                            elif options:
                                notion_properties[p_name] = {"multi_select": [{"name": options[0]}]}
                            else:
                                notion_properties[p_name] = {"multi_select": [{"name": "Instagram"}]}
                        elif p_type == "select":
                            options = [o["name"] for o in p_val.get("select", {}).get("options", [])]
                            matched = next((o for o in options if any(k in o.lower() for k in ("reels", "instagram", "shorts", "feed"))), None)
                            if matched:
                                notion_properties[p_name] = {"select": {"name": matched}}
                            elif options:
                                notion_properties[p_name] = {"select": {"name": options[0]}}
                        break
            else:
                gdrive_web_url = None
                cloud_info = {"folder_url": None, "files": {}, "is_direct_folder": False}
                if gdrive_result.get("synced"):
                    folder_name = gdrive_result.get("folder_name") or title or "Corte Editorial DNZZ"
                    if gdrive_result.get("cloud_folder_url"):
                        cloud_info = {
                            "folder_url": gdrive_result["cloud_folder_url"],
                            "files": gdrive_result.get("cloud_file_links", {}) or {},
                            "is_direct_folder": True,
                        }
                    else:
                        cloud_info = resolve_gdrive_cloud_info(folder_name)
                    gdrive_web_url = cloud_info.get("folder_url") or f"https://drive.google.com/drive/folders/{PARENT_CONTEUDO_FINAL_CLOUD_ID}"
                notion_properties = {
                    "title": [{"text": {"content": title[:2000]}}]
                }

            # Monta o corpo da página no Notion
            children_blocks: List[Dict[str, Any]] = []

            # Bloco de Callout com destaque do Manifesto e indicação de Foto/Vídeo
            orig_filename = row_dict.get('original_filename') or video_filename or ''
            orig_parent_name = Path(orig_file_path).parent.name if orig_file_path else ''
            orig_info = f"{orig_filename} ({orig_parent_name})" if orig_parent_name else orig_filename

            if final_image_path and video_path:
                callout_text = (
                    f"✦ Material Criado pelo Acervo Editorial DNZZ\n"
                    f"Tema: {title}\n"
                    f"Arquivo de Origem: {orig_info}\n\n"
                    f"💡 Decisão de Postagem: Foto Feed Instagram (1:1 / 4:5) e Vídeo Reels (9:16) disponibilizados separadamente para você decidir se posta a foto ou o vídeo!"
                )
                callout_icon = "📸"
            elif final_image_path and not video_path:
                callout_text = (
                    f"✦ Material Criado pelo Acervo Editorial DNZZ (Somente Foto)\n"
                    f"Tema: {title}\n"
                    f"Arquivo de Origem: {orig_info}\n\n"
                    f"📸 Modo Somente Foto: Imagem preparada para publicação direta sem geração de vídeo."
                )
                callout_icon = "📸"
            else:
                callout_text = f"Material gerado pelo Acervo Editorial DNZZ\nTema: {title}\nArquivo de Origem: {orig_info}"
                callout_icon = "🎬"

            children_blocks.append({
                "object": "block",
                "type": "callout",
                "callout": {
                    "rich_text": [{
                        "type": "text",
                        "text": {"content": callout_text}
                    }],
                    "icon": {"emoji": callout_icon}
                }
            })

            # Título de Copy do Post
            children_blocks.append({
                "object": "block",
                "type": "heading_2",
                "heading_2": {
                    "rich_text": [{"type": "text", "text": {"content": "📝 Texto da Legenda / Copy do Post"}}]
                }
            })

            # Conteúdo da legenda quebrado em parágrafos
            caption_paragraphs = [p.strip() for p in (caption or "Sem legenda gerada.").split("\n") if p.strip()]
            for p_text in caption_paragraphs:
                children_blocks.append({
                    "object": "block",
                    "type": "paragraph",
                    "paragraph": {
                        "rich_text": [{"type": "text", "text": {"content": p_text[:2000]}}]
                    }
                })

            # Bloco de Google Drive com links diretos clicáveis
            if gdrive_result.get("synced"):
                children_blocks.append({
                    "object": "block",
                    "type": "heading_3",
                    "heading_3": {
                        "rich_text": [{"type": "text", "text": {"content": "📁 Arquivos e Links Diretos (Google Drive & Mac Local)"}}]
                    }
                })

                folder_path = gdrive_result.get("folder_path", "")
                callout_rich_text: List[Dict[str, Any]] = [
                    {
                        "type": "text",
                        "text": {"content": "🌐 📁 Abrir Pasta deste Conteúdo no Google Drive Web\n", "link": {"url": gdrive_web_url}},
                        "annotations": {"bold": True, "color": "blue"}
                    },
                    {
                        "type": "text",
                        "text": {"content": "📂 🖥️ Revelar Pasta deste Conteúdo no Finder do Mac\n\n", "link": {"url": f"http://localhost:8000/api/open-local?path={urllib.parse.quote(folder_path)}"}},
                        "annotations": {"bold": True, "color": "green"}
                    },
                    {
                        "type": "text",
                        "text": {"content": "Arquivos organizados e prontos para postagem:\n"},
                        "annotations": {"bold": True}
                    }
                ]

                # 1. Foto Post Feed
                photo_fn = gdrive_result.get("photo_filename")
                photo_url = cloud_info.get("files", {}).get(photo_fn) if photo_fn else None
                if not photo_url and gdrive_result.get("photo_path"):
                    photo_url = f"http://localhost:8000/api/view-file?path={urllib.parse.quote(gdrive_result['photo_path'])}"

                if photo_fn:
                    callout_rich_text.append({"type": "text", "text": {"content": "• 📸 Foto Post Feed (Instagram 1080px): "}})
                    if photo_url:
                        callout_rich_text.append({
                            "type": "text",
                            "text": {"content": f"{photo_fn}\n", "link": {"url": photo_url}},
                            "annotations": {"bold": True, "color": "blue"}
                        })
                    else:
                        callout_rich_text.append({"type": "text", "text": {"content": f"{photo_fn}\n"}})

                # 2. Vídeo Reels 9:16
                video_fn = gdrive_result.get("video_filename")
                video_url = cloud_info.get("files", {}).get(video_fn) if video_fn else None
                if not video_url and gdrive_result.get("video_path"):
                    video_url = f"http://localhost:8000/api/view-file?path={urllib.parse.quote(gdrive_result['video_path'])}"

                if video_fn:
                    callout_rich_text.append({"type": "text", "text": {"content": "• 🎬 Vídeo Reels 9:16 (Cortes Cinematográficos): "}})
                    if video_url:
                        callout_rich_text.append({
                            "type": "text",
                            "text": {"content": f"{video_fn}\n", "link": {"url": video_url}},
                            "annotations": {"bold": True, "color": "blue"}
                        })
                    else:
                        callout_rich_text.append({"type": "text", "text": {"content": f"{video_fn}\n"}})

                # 3. Legenda e Copy (.txt)
                txt_fn = gdrive_result.get("txt_filename")
                txt_url = cloud_info.get("files", {}).get(txt_fn) if txt_fn else None
                if not txt_url and gdrive_result.get("txt_path"):
                    txt_url = f"http://localhost:8000/api/view-file?path={urllib.parse.quote(gdrive_result['txt_path'])}"

                if txt_fn:
                    callout_rich_text.append({"type": "text", "text": {"content": "• 📄 Legenda e Copy Pronta (.txt): "}})
                    if txt_url:
                        callout_rich_text.append({
                            "type": "text",
                            "text": {"content": f"{txt_fn}\n", "link": {"url": txt_url}},
                            "annotations": {"bold": True, "color": "blue"}
                        })
                    else:
                        callout_rich_text.append({"type": "text", "text": {"content": f"{txt_fn}\n"}})

                # 4. Detalhe da foto original e caminhos no disco
                orig_file = orig_file_path or ""
                callout_rich_text.append({"type": "text", "text": {"content": f"\n📍 Pasta Local no Mac: {folder_path}\n"}})
                if orig_file and os.path.exists(orig_file):
                    callout_rich_text.append({
                        "type": "text",
                        "text": {"content": "🔍 Revelar Foto Original de Origem no Finder\n", "link": {"url": f"http://localhost:8000/api/open-local?path={urllib.parse.quote(orig_file)}"}},
                        "annotations": {"bold": True, "color": "orange"}
                    })
                    callout_rich_text.append({"type": "text", "text": {"content": f"Arquivo de Origem: {orig_file}"}})

                children_blocks.append({
                    "object": "block",
                    "type": "callout",
                    "callout": {
                        "rich_text": callout_rich_text,
                        "icon": {"emoji": "🌐"}
                    }
                })
            elif orig_file_path:
                children_blocks.append({
                    "object": "block",
                    "type": "heading_3",
                    "heading_3": {
                        "rich_text": [{"type": "text", "text": {"content": "📂 Localização da Foto no Finder (Mac)"}}]
                    }
                })
                children_blocks.append({
                    "object": "block",
                    "type": "callout",
                    "callout": {
                        "rich_text": [
                            {
                                "type": "text",
                                "text": {"content": "🔍 Revelar Foto no Finder\n", "link": {"url": f"http://localhost:8000/api/open-local?path={urllib.parse.quote(orig_file_path)}"}},
                                "annotations": {"bold": True, "color": "orange"}
                            },
                            {
                                "type": "text",
                                "text": {"content": f"Endereço no Finder: {orig_file_path}"}
                            }
                        ],
                        "icon": {"emoji": "📂"}
                    }
                })

            # Criação da Página no Notion
            if is_database:
                create_payload = {
                    "parent": {"database_id": target_id},
                    "properties": notion_properties,
                    "children": children_blocks[:95]
                }
            else:
                create_payload = {
                    "parent": {"page_id": target_id},
                    "properties": notion_properties,
                    "children": children_blocks[:95]
                }

            post_resp = client.post("https://api.notion.com/v1/pages", headers=headers, json=create_payload)
            if post_resp.status_code not in (200, 201):
                raise ValueError(f"Erro ao criar página no Notion ({post_resp.status_code}): {post_resp.text}")

            created_page = post_resp.json()
            page_id = created_page.get("id")
            page_url = created_page.get("url")

            # Atualiza o banco SQLite para registrar o vínculo com o Notion, copy e título limpo
            try:
                conn.execute(
                    "UPDATE derived_materials SET notion_page_id = ?, notion_url = ?, title = ?, caption_copy = ? WHERE id = ?",
                    (page_id, page_url, title, caption, material_id)
                )
                conn.commit()
            except Exception as e_sql:
                logger.warning(f"Não foi possível salvar notion_page_id no sqlite: {e_sql}")

            logger.info(f"Material {material_id} publicado no Notion com sucesso: {page_url}")

            return {
                "success": True,
                "notion_page_id": page_id,
                "notion_url": page_url,
                "gdrive_synced": gdrive_result.get("synced", False),
                "gdrive_folder": gdrive_result.get("folder_path"),
                "gdrive_web_url": gdrive_web_url,
                "files_copied": gdrive_result.get("files_copied", []),
                "title": title
            }

    try:
        if db_connection:
            return _execute(db_connection)
        else:
            with db_manager.get_connection() as conn:
                return _execute(conn)
    except Exception as e_main:
        logger.error(f"Erro ao publicar material {material_id} no Notion/Drive: {e_main}", exc_info=True)
        return {
            "success": False,
            "detail": f"Erro na publicação: {str(e_main)}",
            "gdrive_synced": False,
            "title": "Material"
        }

def publish_photo_to_notion_and_drive(
    file_id: int,
    material_id: Optional[int] = None,
    caption_copy: Optional[str] = None,
    title: Optional[str] = None,
    video_path: Optional[str] = None,
    video_filename: Optional[str] = None
) -> Dict[str, Any]:
    """
    Publica no Notion e no Google Drive o material criado a partir de uma foto:
    - Salva a foto original formatada para post de feed do Instagram (1:1 / 4:5 1080px).
    - Salva o vídeo Reels 9:16 gerado pelo Acervo Editorial.
    - Salva a legenda escolhida pelo usuário.
    - Cria a página no Notion com ambos os formatos separados para o usuário decidir postar foto ou vídeo.
    """
    from backend.app.database import db_manager
    from backend.app.lineage import record_derived_material

    with db_manager.get_connection() as conn:
        file_rec = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
        if not file_rec:
            raise ValueError(f"Arquivo de foto {file_id} não encontrado.")
        file_dict = dict(file_rec)

    effective_mat_id = material_id
    if not effective_mat_id:
        with db_manager.get_connection() as conn:
            existing = conn.execute(
                "SELECT id FROM derived_materials WHERE file_id = ? AND material_type IN ('clipe_foto', 'foto_editorial') ORDER BY id DESC LIMIT 1",
                (file_id,)
            ).fetchone()
            if existing:
                effective_mat_id = existing["id"]

    if not effective_mat_id:
        stem = Path(file_dict["file_path"]).stem
        is_photo_only = not bool(video_path)
        effective_mat_id = record_derived_material(
            file_id=file_id,
            material_type="foto_editorial" if is_photo_only else "clipe_foto",
            title=title or (f"Foto Editorial ({stem})" if is_photo_only else f"Clipe Dinâmico 9:16 ({stem})"),
            video_path=video_path,
            video_filename=video_filename,
            caption_copy=caption_copy,
            theme_title=title,
            metadata={"format": "photo_only_editorial" if is_photo_only else "photo_reels_3cuts"}
        )

    return publish_to_notion_and_drive(
        material_id=effective_mat_id,
        caption_copy=caption_copy,
        custom_title=title,
        image_path=file_dict["file_path"]
    )


def publish_quote_to_notion(
    quote_id: int,
    target_page_id: Optional[str] = None
) -> Dict[str, Any]:
    """Publica a citação selecionada com a legenda gerada como página estruturada no Notion."""
    from backend.app.database import db_manager

    with db_manager.get_connection() as conn:
        cur = conn.cursor()
        cur.execute("SELECT * FROM quotes WHERE id = ?", (quote_id,))
        row = cur.fetchone()
        if not row:
            raise ValueError(f"Citação ID {quote_id} não encontrada.")
        quote = dict(row)

    cfg = get_notion_config()
    token = cfg.get("token")
    if not token:
        raise ValueError("Token do Notion não configurado.")

    parent_id = extract_notion_database_id(target_page_id or cfg.get("database_id"))
    if not parent_id:
        raise ValueError("ID da base ou página do Notion não configurado.")

    headers = {
        "Authorization": f"Bearer {token}",
        "Notion-Version": "2022-06-28",
        "Content-Type": "application/json"
    }

    quote_text = quote.get("quote_text", "")
    author = quote.get("author", "Desconhecido")
    book = quote.get("book_title", "Acervo DNZZ")
    theme = quote.get("theme", "Geral")
    caption = quote.get("generated_caption") or ""

    title_display = f"{author}: {quote_text[:60]}..." if len(quote_text) > 60 else f"{author}: {quote_text}"

    children = [
        {
            "object": "block",
            "type": "callout",
            "callout": {
                "rich_text": [
                    {
                        "type": "text",
                        "text": {"content": f"“{quote_text}”\n\n— {author} ({book})"},
                        "annotations": {"bold": True, "italic": True}
                    }
                ],
                "icon": {"type": "emoji", "emoji": "📖"},
                "color": "yellow_background"
            }
        }
    ]

    if caption:
        children.append({
            "object": "block",
            "type": "callout",
            "callout": {
                "rich_text": [
                    {
                        "type": "text",
                        "text": {"content": f"LEGENDA DNZZ (PRONTA PARA O POST):\n\n{caption}"}
                    }
                ],
                "icon": {"type": "emoji", "emoji": "✒️"},
                "color": "gray_background"
            }
        })

    children.append({
        "object": "block",
        "type": "paragraph",
        "paragraph": {
            "rich_text": [
                {
                    "type": "text",
                    "text": {"content": f"Tema Editorial: {theme} | Status: Post DNZZ"}
                }
            ]
        }
    })

    payload: Dict[str, Any] = {
        "parent": {"database_id": parent_id},
        "properties": {
            "title": {
                "title": [{"type": "text", "text": {"content": title_display}}]
            }
        },
        "children": children
    }

    with httpx.Client(timeout=25.0) as client:
        resp = client.post("https://api.notion.com/v1/pages", headers=headers, json=payload)
        if resp.status_code != 200:
            payload["parent"] = {"page_id": parent_id}
            resp = client.post("https://api.notion.com/v1/pages", headers=headers, json=payload)
            if resp.status_code != 200:
                raise ValueError(f"Erro ao publicar no Notion ({resp.status_code}): {resp.text}")

        res_data = resp.json()
        notion_page_id = res_data.get("id")
        notion_url = res_data.get("url")

        with db_manager.get_connection() as conn:
            conn.execute(
                "UPDATE quotes SET notion_page_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                (notion_page_id, quote_id)
            )

        return {
            "status": "success",
            "notion_page_id": notion_page_id,
            "notion_url": notion_url,
            "title": title_display
        }


