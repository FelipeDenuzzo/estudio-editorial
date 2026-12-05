import time
import requests
import subprocess
import sys

def main():
    print("Iniciando monitor de varredura do Acervo Editorial...")
    while True:
        try:
            res = requests.get("http://127.0.0.1:8000/api/scan/status", timeout=5)
            if res.ok:
                data = res.json()
                if not data.get("is_running", False):
                    processed = data.get("processed", 0)
                    total = data.get("total_found", 0)
                    msg = f"Varredura concluída! {processed} arquivos processados com sucesso no Acervo Editorial."
                    print(msg)
                    # Som e notificação nativa do macOS
                    try:
                        subprocess.run([
                            "osascript", "-e",
                            f'display notification "{msg}" with title "Acervo Editorial" sound name "Glass"'
                        ], check=False)
                        subprocess.run(["afplay", "/System/Library/Sounds/Glass.aiff"], check=False)
                    except Exception as e:
                        print(f"Erro ao emitir alerta sonoro: {e}")
                    break
        except Exception as e:
            pass
        time.sleep(3)

if __name__ == "__main__":
    main()
