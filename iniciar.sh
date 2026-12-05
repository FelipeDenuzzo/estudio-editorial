#!/bin/bash
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

PID_FILE="$DIR/.acervo.pid"

if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if ps -p "$PID" > /dev/null 2>&1; then
        echo "A aplicação já está rodando (PID $PID)."
        echo "Abrindo navegador em http://localhost:8000 ..."
        open "http://localhost:8000"
        exit 0
    else
        rm -f "$PID_FILE"
    fi
fi

export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

if [ ! -d "$DIR/.venv" ]; then
    echo "Ambiente virtual .venv não encontrado em $DIR. Executando configuração inicial..."
    uv venv "$DIR/.venv"
    "$DIR/.venv/bin/uv" pip install -r "$DIR/requirements.txt"
fi

echo "Iniciando servidor local do Acervo Editorial em 127.0.0.1:8000 ..."
"$DIR/.venv/bin/uvicorn" backend.app.main:app --host 127.0.0.1 --port 8000 > "$DIR/acervo.log" 2>&1 &
SERVER_PID=$!
echo "$SERVER_PID" > "$PID_FILE"

# Aguarda inicialização (até 15 segundos)
for i in {1..30}; do
    if curl -s "http://127.0.0.1:8000/api/system/info" > /dev/null 2>&1; then
        echo "Servidor pronto (PID $SERVER_PID)!"
        echo "Abrindo no navegador: http://localhost:8000"
        open "http://localhost:8000"
        echo ""
        echo "Para encerrar a aplicação a qualquer momento, execute:"
        echo "  ./encerrar.sh"
        exit 0
    fi
    sleep 0.5
done

echo "Aviso: O servidor iniciou com PID $SERVER_PID mas não respondeu a tempo na porta 8000."
echo "Verifique os logs em: $DIR/acervo.log"
