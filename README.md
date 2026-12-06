# Infera Engine

An evidence-driven multi-agent reasoning system for analyzing evolving events, evaluating competing hypotheses, and generating explainable forecasts.

## Overview

Infera Engine is designed to analyze complex, rapidly changing topics by combining evidence from multiple sources into a structured reasoning pipeline.

Rather than producing a single answer from a language model, Infera decomposes the problem into specialized stages. Each stage contributes a well-defined output that is used by the next stage, resulting in forecasts that can be traced back to the supporting evidence.

The system is intended for analytical tasks such as policy analysis, geopolitical events, market intelligence, technology trends, and other domains where conclusions must be supported by verifiable information.

---

## Objectives

- Collect evidence from multiple sources
- Extract structured claims and entities
- Identify relationships between entities
- Detect conflicting information
- Evaluate multiple hypotheses
- Generate explainable future scenarios
- Produce transparent analytical reports

---

## Architecture

```
                    External Sources
                           │
                           ▼
                 Evidence Collection
                           │
                           ▼
                    Research Agent
                           │
                           ▼
                    Planner Agent
                           │
                           ▼
                Evidence Processing
                           │
                           ▼
                  Claim Extraction
                           │
                           ▼
                  Entity Extraction
                           │
                           ▼
               Knowledge Graph Builder
                           │
                           ▼
              Contradiction Detection
                           │
                           ▼
               Scenario Generation
                           │
                           ▼
                    Critic Agent
                           │
                           ▼
                  Intelligence Report
```

---

## Multi-Agent Workflow

Infera uses functional agents rather than simulated personas.

| Agent | Responsibility |
|-------|----------------|
| Research Agent | Collects relevant evidence |
| Planner Agent | Breaks the task into analytical steps |
| Claim Processor | Extracts factual claims |
| Entity Processor | Identifies entities and relationships |
| Knowledge Graph Builder | Organizes structured information |
| Contradiction Analyzer | Detects conflicting evidence |
| Scenario Generator | Produces plausible future outcomes |
| Critic Agent | Reviews assumptions and reasoning |
| Report Generator | Produces the final analytical report |

Each agent performs a single responsibility and communicates through structured state.

---

## Project Structure

```
Infera-Engine/

├── frontend/
│   └── src/
├── api.py
├── core/
│   ├── agents/
│   ├── nodes/
│   ├── tools/
│   ├── graph.py
│   ├── models.py
│   └── state.py
│
├── ui/
├── utils/
│
├── app.py
├── requirements.txt
└── README.md
```

---

## Technology Stack

### Backend

- Python
- FastAPI

### Agent Orchestration

- LangGraph

### Language Models

- OpenRouter API

### Knowledge Representation

- NetworkX

### Frontend

- React
- Vite

---

## Setup

Create and activate a virtual environment, then install the Python dependencies:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create `.env` and set your OpenRouter API key:

```bash
OPENROUTER_API_KEY=your_key_here
```

All analysis stages use OpenRouter. The default model is
`openai/gpt-oss-120b`; set `OPENROUTER_MODEL` in `.env` to use another model
available on OpenRouter. Start the backend and frontend in separate terminals:

```bash
uvicorn api:app --reload
```

```bash
cd frontend
npm install
npm run dev
```

## Current Capabilities

- Multi-agent reasoning workflow
- Evidence collection
- Search integration
- Task planning
- Scenario generation
- Critical review
- Structured reporting

---

## Planned Features

- Claim extraction
- Entity linking
- Knowledge graph visualization
- Narrative clustering
- Contradiction analysis
- Confidence estimation
- Interactive evidence explorer
- Timeline analysis
- Exportable analytical reports

---

## Design Principles

- Evidence before conclusions
- Independent functional agents
- Explainable reasoning
- Traceable outputs
- Modular architecture
- Deterministic processing where practical

---

## Disclaimer

Infera Engine is an analytical reasoning framework intended to assist investigation and decision support. Forecasts are generated from available evidence and should be interpreted as analytical scenarios rather than definitive predictions.

---

## License

MIT License