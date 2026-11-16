# PDF AI Chatbot (RAG)

A local Retrieval-Augmented Generation (RAG) AI Chatbot backend built with **Node.js / Express**, **PostgreSQL (`pgvector`)**, and **Ollama**.

Upload PDF documents, automatically slice and embed them into vector space, and query them using an LLM that replies strictly grounded in your document's text with citations and match confidence scores.

---

## 🛠️ Prerequisites for Any Laptop

1. **Node.js** (v18 or higher) & **npm**
2. **Ollama** installed ([https://ollama.com](https://ollama.com))
3. **PostgreSQL with `pgvector`** (either installed locally or via **Docker**)

---

## 🚀 Quick Setup on a New Laptop

### Step 1: Get the Code
Clone or transfer this project folder to your new laptop:
```bash
git clone <your-repo-url>
cd AI-chatbot
```

### Step 2: Install Node Dependencies
```bash
npm install
```

### Step 3: Configure Environment
Copy the example environment file and adjust if necessary:
```bash
cp .env.example .env
```

---

### Step 4: Start Database with `pgvector`

You can use **Docker** (recommended — zero installation headache) or your **local PostgreSQL**:

#### Option A: Using Docker (Recommended)
Make sure Docker Desktop is running, then run:
```bash
docker compose up -d
```
*(This starts PostgreSQL 16 with the `pgvector` extension pre-installed on port 5432).*

In your `.env`, set:
```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ai_chatbot
DB_USER=postgres
DB_PASSWORD=postgrespassword
```

#### Option B: Using Local PostgreSQL
If you already have PostgreSQL and `pgvector` installed on your machine, create the database in `psql` or pgAdmin:
```sql
CREATE DATABASE ai_chatbot;
```
Then configure your database user and password in `.env`.

---

### Step 5: Pull Ollama Models
Make sure Ollama is running (`ollama serve`), then pull the required models in your terminal:
```bash
# 1. Embedding model (768 dimensions)
ollama pull nomic-embed-text

# 2. Chat LLM
ollama pull qwen2.5:3b
```

---

### Step 6: Initialize Database Schema
Run the database setup script to create the tables (`documents` and `document_chunks`) and enable `pgvector`:
```bash
npm run setup-db
```

---

### Step 7: Run the Application
Start the server in development mode:
```bash
npm run dev
```

The server will be running at `http://localhost:3000`.

---

## 📡 API Endpoints

### 1. Health Check
```http
GET /
```

### 2. Upload and Index a PDF
```http
POST /api/pdf/upload
Content-Type: multipart/form-data
Body:
  pdf: <file>
  userId: "user_123" (optional, defaults to "default_user")
```

### 3. Vector Similarity Search
```http
POST /api/search
Content-Type: application/json
Body:
{
  "question": "What is RAG?"
}
```

### 4. RAG Chat Query
```http
POST /api/chat
Content-Type: application/json
Body:
{
  "message": "Explain what a database is.",
  "userId": "default_user",
  "documentId": 1
}
```

