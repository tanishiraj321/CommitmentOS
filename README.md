# CommitmentOS

**An AI-powered academic commitment and conflict management system for students.**

CommitmentOS helps students manage academic commitments by extracting important information from uploaded documents, identifying conflicting deadlines or instructions, and providing a centralized dashboard to review and resolve conflicts.

## Features

- **Document Upload:** Upload academic PDFs containing schedules, assignments, notices, and deadlines.
- **AI-Powered Extraction:** Extract structured academic commitments from documents.
- **Conflict Detection:** Identify potentially conflicting deadlines, schedules, and academic instructions.
- **Evidence Tracking:** Preserve document references and page-level evidence for extracted information.
- **Human-in-the-Loop Resolution:** Allow users to review and resolve detected conflicts.
- **Change History:** Maintain a record of conflict resolutions and changes.
- **MCP Integration:** Expose application capabilities through Model Context Protocol (MCP).

## Tech Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| AI Integration | OpenAI API |
| Database | MongoDB Atlas |
| Authentication | Clerk |
| Document Processing | PyMuPDF |
| AI Tool Integration | Model Context Protocol (MCP) |

## Project Structure

```text
CommitmentOS/
├── backend/
│   ├── lib/
│   ├── models/
│   ├── routers/
│   ├── services/
│   ├── tests/
│   ├── clerk_auth.py
│   ├── mcp_server.py
│   ├── server.py
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── memory/
├── tests/
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

- Python 3.12+
- Node.js and npm
- MongoDB Atlas account
- Clerk account
- OpenAI API key

### 1. Clone the repository

```bash
git clone https://github.com/tanishiraj321/CommitmentOS.git
cd CommitmentOS
```

### 2. Set up the backend

```bash
python -m venv .venv
```

Activate the virtual environment on Windows:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
cd backend
pip install -r requirements.txt
```

Create a `.env` file inside the `backend` directory:

```env
OPENAI_API_KEY=your_openai_api_key
LLM_MODEL=gpt-5.4

MONGO_URL=your_mongodb_connection_string
DB_NAME=commitmentos

# Add the Clerk configuration required by the application
```

Start the backend:

```bash
python -m uvicorn server:app --reload --host 127.0.0.1 --port 8000
```

### 3. Set up the frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local development URL displayed by Vite, normally:

```text
http://localhost:3000
```

## How It Works

1. Students upload academic documents in PDF format.
2. The system extracts relevant academic information.
3. AI converts extracted information into structured commitments.
4. The application identifies potential conflicts between commitments.
5. Students review the evidence and decide how to resolve conflicts.
6. Changes and resolutions are maintained in the system.

## Project Goal

The goal of CommitmentOS is to reduce academic scheduling confusion by turning scattered academic documents into structured, actionable commitments.

## Status

Currently under development.

---

**CommitmentOS — Bringing clarity to academic commitments.**
