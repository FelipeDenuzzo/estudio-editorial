# Gerenciamento de Pastas em Modal & Limpeza da Tela Principal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mover a seção de Pastas Monitoradas para um modal dedicado acessível pelo cabeçalho `[ 📁 Fontes & Pastas (N) ]`, adicionando funcionalidade de desvincular pastas (`DELETE /api/folders/{id}`) e liberando 100% da área útil da página inicial para a Galeria de Conteúdos e cortes.

**Architecture:** 
1. Endpoint FastAPI `DELETE /api/folders/{folder_id}` para desvincular pastas do catálogo local com segurança de integridade referencial.
2. Componente React `FoldersManagementModal.jsx` com suporte completo a seletor nativo macOS, progresso de varredura, limpeza de cache iCloud, revarredura e desvinculação com badges amigáveis.
3. Atualização de `App.jsx` adicionando o botão no cabeçalho com indicador de contagem e estado de varredura, removendo o bloco estático da página principal.

**Tech Stack:** React 19, Lucide React, FastAPI, SQLite3 (WAL mode), macOS osascript.

---

## Global Constraints
- Nenhuma ação de desvinculação pode apagar arquivos físicos no Mac/iCloud do usuário.
- O seletor nativo do Finder via `osascript` deve continuar funcionando de dentro do modal.
- Todas as ações existentes (`Abrir no Finder`, `Liberar Espaço HD`, `Revarrer`, `Verificação Completa`) devem ser preservadas sem perda de funcionalidade.
- A Galeria de Conteúdos deve subir para o topo da tela imediatamente quando a página carregar.

## Review Focus
1. Desvinculação de pastas com arquivos catalogados não pode quebrar chaves estrangeiras (`ON DELETE RESTRICT`).
2. Se uma pasta estiver sendo varrida, o status da varredura e a barra de progresso devem continuar visíveis no cabeçalho e dentro do modal.
3. Se todas as pastas forem desvinculadas (0 pastas), a tela inicial deve exibir um card amigável convidando o usuário a adicionar uma pasta.
4. Nomes de pastas longos do iCloud devem exibir um nome amigável destacado com badge `iCloud` ou `Local`.
5. Fechamento do modal (tecla ESC, backdrop click ou botão X) não deve interromper varreduras em segundo plano.

---

### Task 1: Endpoint de Desvinculação no Backend (`DELETE /api/folders/{folder_id}`)

**Files:**
- Modify: `backend/app/main.py:200-240`

**Interfaces:**
- Produces: `DELETE /api/folders/{folder_id} -> {"status": "success", "message": "..."}`

- [ ] **Step 1: Implementar rota `DELETE /api/folders/{folder_id}` em `backend/app/main.py`**
  Remover registros dependentes em cascata controlada (`content_files`, `video_speech_index`, `derived_materials`, `files`, `folders`) sem tocar no disco.

- [ ] **Step 2: Testar rota via curl no terminal**
  Testar a deleção de uma pasta de teste simulada e verificar retorno 200 OK.

- [ ] **Step 3: Commit**
  `git commit -m "feat(backend): add DELETE /api/folders/{folder_id} endpoint"`

---

### Task 2: Criar Componente `FoldersManagementModal.jsx`

**Files:**
- Create: `frontend/src/FoldersManagementModal.jsx`

**Interfaces:**
- Consumes: `isOpen: bool`, `onClose: func`, `folders: array`, `onFolderChange: func`, `scanStatus: object`, `onTriggerScan: func`, `onCancelScan: func`, `onEvictFolder: func`, `evictingFolderId: int`, `addToast: func`

- [ ] **Step 1: Criar arquivo `frontend/src/FoldersManagementModal.jsx`**
  Implementar modal com backdrop blur, header elegante, barra de cadastro de pasta com botão nativo `📂 Escolher Pasta no Mac...`, barra de progresso de varredura ativa e lista de pastas em cards com badges `iCloud` / `Local`.

- [ ] **Step 2: Adicionar botão `[ 🗑️ Desvincular ]` em cada card de pasta**
  Com confirmação rápida para evitar cliques acidentais e chamada a `DELETE /api/folders/{id}`.

- [ ] **Step 3: Commit**
  `git commit -m "feat(frontend): create FoldersManagementModal component"`

---

### Task 3: Integrar no `App.jsx` e Limpar a Página Inicial

**Files:**
- Modify: `frontend/src/App.jsx:90-120, 890-950, 1000-1065`

- [ ] **Step 1: Importar `FoldersManagementModal` em `App.jsx`**
  Adicionar estado `const [showFoldersModal, setShowFoldersModal] = useState(false)`.

- [ ] **Step 2: Adicionar botão `[ 📁 Fontes & Pastas ({folders.length}) ]` no cabeçalho**
  Posicionado junto aos botões `[ 📝 Notion & Drive ]` e `[ 📖 Manifesto ]`. Adicionar indicador pulsante quando `scanStatus.is_running`.

- [ ] **Step 3: Remover a seção estática `<section className="section-card">` de Pastas Monitoradas do fluxo principal**
  Substituir por estado vazio condicional caso `folders.length === 0` (card convidativo com botão para abrir o modal).

- [ ] **Step 4: Conectar handlers de exclusão e atualização de pastas**

- [ ] **Step 5: Commit**
  `git commit -m "feat(frontend): integrate FoldersManagementModal and clean up main feed"`

---

### Task 4: Compilação, Reinicialização e Verificação Visual

- [ ] **Step 1: Compilar frontend com `npm run build`**
- [ ] **Step 2: Reiniciar servidor backend Uvicorn**
- [ ] **Step 3: Validar carregamento no navegador**
  Verificar que a Galeria de Conteúdos agora é a primeira seção visível no topo, e o botão `[ 📁 Fontes & Pastas ]` abre o modal completo com todas as funções ativas.
