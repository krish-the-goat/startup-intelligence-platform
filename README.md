# Startup Research Intelligence Tool

A full-stack, multi-tenant SaaS application that uses RAG (Retrieval-Augmented Generation) and web scraping to provide deep, sourced insights into any company.

## 🏗️ Architecture

- **Frontend**: React + Vite + TypeScript + Tailwind CSS v4
- **Backend**: FastAPI (Python) — async throughout
- **Database**: PostgreSQL + pgvector (hybrid search: vector + BM25 + RRF)
- **Cache/Queue**: Redis + ARQ (async background worker)
- **AI Stack**: Groq (LLM) + BGE-M3 (embeddings) + Cross-Encoder (reranking)
- **Scraping**: Tavily API + BeautifulSoup + Playwright

## ✨ Key Features

- **Hybrid Search**: Combines vector similarity (pgvector) with full-text BM25 search using Reciprocal Rank Fusion
- **Cross-Encoder Reranking**: Second-pass reranking for superior retrieval precision
- **SSE Streaming**: Real-time token-by-token LLM response streaming (like ChatGPT)
- **Multi-Tenant**: Shared global company data corpus with tenant-isolated watchlists and queries
- **Distributed Locking**: Redis locks prevent duplicate scraping (dogpile prevention)
- **Graceful Degradation**: Per-source failure isolation in the ingestion pipeline

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- API Keys: [Tavily](https://tavily.com) (free), [Groq](https://console.groq.com) (free)

### Setup

1. Clone the repository:
```bash
cd startup-research-tool
```

2. Create your `.env` file:
```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your API keys
```

3. Start everything:
```bash
docker-compose up --build
```

4. Access the app:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:8000/docs (Swagger UI)

### Local Development (without Docker)

**Backend:**
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

**Worker (separate terminal):**
```bash
cd backend
arq app.workers.settings.WorkerSettings
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

## 📊 Tech Stack Rationale

| Decision | Why |
|---|---|
| pgvector over Pinecone | Single transactional store, no dual-write consistency issues in multi-tenant context |
| Vite over Next.js | Login-gated SaaS dashboard doesn't need SSR; Vite is simpler |
| ARQ over Celery | Async-native, matches FastAPI's architecture perfectly |
| BGE-M3 over OpenAI embeddings | Zero cost, supports dense+sparse natively for hybrid search |
| Groq over OpenAI | Free tier available, blazing fast LPU inference |

## 📁 Project Structure

```
startup-research-tool/
├── backend/
│   ├── app/
│   │   ├── api/          # FastAPI route handlers
│   │   ├── core/         # Config, security, rate limiting
│   │   ├── db/           # Models, session
│   │   ├── ingestion/    # Scraping, chunking, freshness
│   │   ├── rag/          # Embedding, retrieval, reranking, answer
│   │   └── workers/      # ARQ background jobs
│   ├── alembic/          # Database migrations
│   └── tests/
├── frontend/
│   └── src/
│       ├── pages/        # Login, Dashboard, CompanyDetail
│       ├── components/   # UI components
│       ├── hooks/        # Custom hooks (useAuth, useSSE)
│       ├── api/          # Typed API client
│       └── context/      # React contexts
├── docker-compose.yml
└── README.md
```

## 🔐 Environment Variables

| Variable | Description | Required |
|---|---|---|
| `TAVILY_API_KEY` | Tavily search API key | Yes |
| `GROQ_API_KEY` | Groq LLM API key | Yes |
| `SECRET_KEY` | JWT signing secret | Yes (change default) |
| `STRIPE_SECRET_KEY` | Stripe API key | No (billing optional) |
| `DATABASE_URL` | PostgreSQL connection string | Auto (Docker) |
| `REDIS_URL` | Redis connection string | Auto (Docker) |

## 📝 License

MIT
