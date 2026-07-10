# TaskFlow

Sistema próprio de produtividade com **Quadro Kanban, Lista de Tarefas, Docs e Chat em tempo real**, com login multiusuário. Roda 100% em sua máquina (ou onde você hospedar), sem custo de licença.

Stack: Node.js + Express + SQLite (backend) e React + Vite (frontend).

---

## 1. Pré-requisitos

Você só precisa de uma coisa instalada: **Node.js** (versão 18 ou superior).

- Baixe em: https://nodejs.org (instale a versão "LTS")
- Para conferir se já está instalado, abra o terminal e digite:
  ```
  node -v
  npm -v
  ```
  Se aparecer um número de versão, está tudo certo.

---

## 2. Baixando os arquivos

Extraia a pasta `taskflow` (que contém `server` e `client`) em um local do seu computador, por exemplo `Documentos/taskflow`.

---

## 3. Rodando o Backend (servidor)

Abra um terminal **dentro da pasta `server`**:

```bash
cd taskflow/server
npm install
npm run dev
```

Se der tudo certo, vai aparecer:
```
TaskFlow server rodando em http://localhost:4000
```

⚠️ Deixe esse terminal aberto — é o "motor" do sistema rodando. O banco de dados (`taskflow.db`) é criado automaticamente nessa pasta na primeira execução.

---

## 4. Rodando o Frontend (interface)

Abra **outro terminal** (novo, sem fechar o primeiro), dentro da pasta `client`:

```bash
cd taskflow/client
npm install
npm run dev
```

Vai aparecer algo como:
```
Local:   http://localhost:5173/
```

---

## 5. Acessando o sistema

Abra o navegador em:

👉 **http://localhost:5173**

Crie sua conta (nome, e-mail e senha) na própria tela — não existe usuário pré-cadastrado. Depois disso você já cai direto no Quadro Kanban.

Para convidar outras pessoas do seu negócio: elas acessam o mesmo endereço (se estiverem na mesma rede/computador) e criam a própria conta — todo mundo compartilha o mesmo quadro, docs e chat.

---

## 6. O que já funciona nesta primeira versão

- **Login/cadastro** com sessão salva (não precisa logar toda hora)
- **Quadro Kanban**: criar colunas, criar tarefas, arrastar e soltar entre colunas, definir prioridade/prazo/responsável, editar e excluir
- **Lista de Tarefas**: visão em lista de tudo que está no quadro
- **Docs**: criar documentos de texto, edição com salvamento automático
- **Chat**: mensagens em tempo real (usa WebSocket via Socket.io), com histórico salvo

---

## 7. Colocando "online de verdade" (acessível de qualquer lugar)

Do jeito que está agora, o sistema roda só no seu computador (`localhost`). Pra ter um link acessível de qualquer lugar (ex: `taskflow.seudominio.com`), o caminho mais simples e **gratuito** é:

1. **Backend:** subir a pasta `server` em um serviço como [Railway](https://railway.app) ou [Render](https://render.com) (ambos têm plano gratuito). Eles rodam `npm install` e `npm start` automaticamente.
2. **Frontend:** subir a pasta `client` na [Vercel](https://vercel.com) ou [Netlify](https://netlify.com) (gratuito).
3. Ajustar duas coisas no código antes do deploy:
   - Em `server/index.js`: trocar `http://localhost:5173` pela URL real do frontend publicado.
   - Em `client/vite.config.js`: o proxy só funciona em desenvolvimento local — em produção, as chamadas `fetch('/api/...')` e o `io('/')` do chat precisam apontar para a URL real do backend publicado (posso te ajudar a ajustar isso quando você tiver escolhido onde vai hospedar).

Se quiser, no próximo passo eu já deixo o código pronto para deploy (variáveis de ambiente, URLs configuráveis) — é só avisar quando você escolher os serviços de hospedagem.

---

## 8. Próximos passos possíveis (evoluções futuras)

Esse é um MVP funcional, não uma cópia completa do ClickUp. Se quiser, dá pra evoluir com:
- Múltiplos quadros/projetos (hoje existe só 1 quadro)
- Comentários dentro das tarefas
- Anexar arquivos
- Notificações
- Permissões (quem é admin, quem é membro)
- Calendário e visão por datas
- Automações simples

É só pedir qual dessas você quer que eu implemente primeiro.
