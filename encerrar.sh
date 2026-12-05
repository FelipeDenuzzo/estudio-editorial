#!/bin/bash

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PID_FILE="$DIR/.acervo.pid"

STOPPED=0

if [ -f "$PID_FILE" ]; then
    PID=$(cat "$PID_FILE")
    if ps -p "$PID" > /dev/null 2>&1; then
        echo "Encerrando servidor Acervo Editorial (PID $PID)..."
        kill "$PID" 2>/dev/null || true
        sleep 1
        if ps -p "$PID" > /dev/null 2>&1; then
            kill -9 "$PID" 2>/dev/null || true
        fi
        STOPPED=1
    fi
    rm -f "$PID_FILE"
fi

# Fallback: check if port 8000 is still bound by uvicorn
FALLBACK_PID=$(lsof -ti tcp:8000 2>/dev/null || true)
if [ -n "$FALLBACK_PID" ]; then
    echo "Encerrando processo remanescente na porta 8000 (PID $FALLBACK_PID)..."
    kill "$FALLBACK_PID" 2>/dev/null || true
    STOPPED=1
fi

if [ "$STOPPED" -eq 1 ]; then
    echo "Aplicação encerrada com sucesso."
else
    echo "Nenhuma instância em execução foi encontrada."
fi
