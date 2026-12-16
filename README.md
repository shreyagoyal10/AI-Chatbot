# PDF AI Chatbot (Full-Stack RAG)

A full-stack, multi-user **Retrieval-Augmented Generation (RAG)** AI Chatbot built with **React + Vite**, **Node.js / Express**, **PostgreSQL (`pgvector`)**, and **Ollama**.

Users can sign up/log in with JWT authentication, upload PDF documents, and chat with their files over live **Server-Sent Events (SSE)** with persistent conversation history and relevance-scored source citations.

---

## Key Features

- **JWT Authentication & User Isolation:** Register/Login with `bcryptjs` password hashing and `Bearer` JWT middleware (`req.user.userId` scoping across all PDFs, searches, and chat histories).
- **PDF Ingestion Pipeline:** Upload PDFs up to 10 MB, deduplicate per user, extract text with `pdf-parse`, split into overlapping chunks (`100` words, `20` overlap), embed with `nomic-embed-text` (768 dims), and batch-insert transactionally.
- **Vector Search (`pgvector` + HNSW):** Cosine-distance similarity search accelerated by an HNSW index with configurable `MAX_COSINE_DISTANCE` filtering to reject weak/off-topic matches.
- **Conversational RAG & SSE Streaming:** Loads recent chat turns, enriches short follow-up questions with prior context, handles greetings naturally before PDF upload, and streams responses token-by-token from `qwen2.5:3b`.
- **React + Vite UI (`frontend/`):** Login/Sign-Up flow and a 2-pane Midnight Slate & Indigo workspace (PDF search, upload, delete, chat history, Clear Chat, and expandable citation cards).

---

## Project Structure

```text
AI-Chatbot/
├── backend/                  # Express API, Auth, PDF ingestion, RAG & SSE chat
├── frontend/                 # React + Vite SPA
├── docker-compose.yml        # PostgreSQL 16 + pgvector container
└── sample_coding_concepts_for_rag.pdf
```

---

## Prerequisites

1. **Node.js** (v18+) & **npm**
2. **Docker Desktop** (or local PostgreSQL 16 with `pgvector`)
3. **Ollama** ([https://ollama.com](https://ollama.com))

---

## Quick Setup

### 1. Start PostgreSQL (`pgvector`)
From the project root:
```bash
docker compose up -d
```
*(Starts PostgreSQL 16 with `pgvector` on port `5434`.)*

### 2. Pull Ollama Models
```bash
ollama pull nomic-embed-text
ollama pull qwen2.5:3b
```

### 3. Configure & Run Backend (`http://localhost:3000`)
```bash
cd backend
npm install
cp .env.example .env
```
Update `backend/.env` to match `docker-compose.yml` and set your JWT secret:
```env
PORT=3000
OLLAMA_URL=http://localhost:11434
CHAT_MODEL=qwen2.5:3b
EMBEDDING_MODEL=nomic-embed-text
MAX_COSINE_DISTANCE=0.55

DB_HOST=localhost
DB_PORT=5434
DB_NAME=ai_chatbot
DB_USER=postgres
DB_PASSWORD=postgrespassword

JWT_SECRET=your_long_random_secret_here
JWT_EXPIRES_IN=7d
```

Initialize tables and start the backend:
```bash
npm run setup-db
npm run dev
```

### 4. Run Frontend (`http://localhost:5173`)
In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173** in your browser.

---

## API Endpoints

> Protected routes require `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/` | No | Health check |
| `POST` | `/api/auth/register` | No | Register `{ userId, name, password }` → `{ user, token }` |
| `POST` | `/api/auth/login` | No | Login `{ userId, password }` → `{ user, token }` |
| `GET` | `/api/auth/me` | Yes | Get current logged-in user profile |
| `POST` | `/api/pdf/upload` | Yes | Upload & index a PDF (`multipart/form-data`, field `pdf`) |
| `GET` | `/api/pdf` | Yes | List logged-in user's PDFs & chunk counts |
| `DELETE` | `/api/pdf/:id` | Yes | Delete a PDF and cascade its vector chunks & chat history |
| `POST` | `/api/search` | Yes | Vector similarity search (`{ question }`) |
| `POST` | `/api/chat` | Yes | Full RAG chat response as JSON (`{ message, documentId? }`) |
| `POST` | `/api/chat/stream` | Yes | Live SSE streaming RAG chat (`{ message, documentId? }`) |
| `GET` | `/api/chat/history` | Yes | Fetch saved messages (`?documentId=...`) |
| `DELETE` | `/api/chat/history` | Yes | Clear saved messages (`?documentId=...`) |
