import json
import logging
import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from core.graph import build_infera_graph
from core.memory import list_saved_topics, load_run, save_run

load_dotenv()

logger = logging.getLogger(__name__)

ANALYSIS_STAGES = [
    {
        "id": "entity",
        "name": "Resolve entity",
        "agent": "Entity Resolver",
        "work": "Identifying the main subject and its context.",
    },
    {
        "id": "research",
        "name": "Research",
        "agent": "Research Planner + Researcher",
        "work": "Preparing research questions, gathering sources, and synthesizing findings.",
    },
    {
        "id": "reconcile",
        "name": "Reconcile entity",
        "agent": "Entity Reconciler",
        "work": "Checking the initial entity profile against the research.",
    },
    {
        "id": "analyze",
        "name": "Analyze evidence",
        "agent": "Analyst",
        "work": "Summarizing current conditions and the key drivers.",
    },
    {
        "id": "uncertainties",
        "name": "Identify uncertainties",
        "agent": "Uncertainty Analyst",
        "work": "Finding the main unknowns that could change the outlook.",
    },
    {
        "id": "scenarios",
        "name": "Develop and review scenarios",
        "agent": "Scenario Generator + Red-team Critic",
        "work": "Drafting three possible futures and challenging their assumptions.",
    },
]

app = FastAPI(title="Infera API")
frontend_origins = os.getenv(
    "INFERA_FRONTEND_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in frontend_origins.split(",")],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class AnalysisRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=500)


def validate_analysis_request(request: AnalysisRequest) -> str:
    topic = request.topic.strip()
    if not topic:
        raise HTTPException(status_code=422, detail="Enter a topic to analyze.")
    if not os.getenv("OPENROUTER_API_KEY"):
        raise HTTPException(
            status_code=503,
            detail="OPENROUTER_API_KEY is not configured on the backend.",
        )
    return topic


def initial_state(topic: str) -> dict:
    return {
        "topic": topic,
        "entity_card": None,
        "base_rate": None,
        "analysis": "",
        "research": "",
        "uncertainties": "",
        "scenarios_text": "",
        "structured_scenarios": None,
        "current_step": "entity",
    }


def persist_analysis(topic: str, result: dict) -> dict:
    save_run(topic, result)
    saved = load_run(topic)
    if saved is None:
        raise RuntimeError("Analysis was not available after saving.")
    result["timestamp"] = saved["timestamp"]
    return result


def encode_event(event: dict) -> str:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


def analysis_event_stream(topic: str):
    state = initial_state(topic)
    graph = build_infera_graph()
    pending_stages = [
        {**stage, "status": "pending"} for stage in ANALYSIS_STAGES
    ]
    yield encode_event({"type": "pipeline", "stages": pending_stages})

    for stage in ANALYSIS_STAGES:
        yield encode_event(
            {"type": "stage", "stage": {**stage, "status": "running"}}
        )
        try:
            result = graph.nodes[stage["id"]].invoke(state)
        except Exception as error:
            logger.exception("Analysis stage %s failed", stage["id"])
            yield encode_event(
                {"type": "stage", "stage": {**stage, "status": "failed"}}
            )
            yield encode_event({"type": "error", "detail": str(error)})
            return

        state.update(result)
        yield encode_event(
            {"type": "stage", "stage": {**stage, "status": "complete"}}
        )

    try:
        persist_analysis(topic, state)
    except OSError as error:
        logger.exception("Could not save analysis for topic %s", topic)
        yield encode_event(
            {
                "type": "error",
                "detail": f"Analysis completed, but saving the report failed: {error}",
            }
        )
        return

    yield encode_event({"type": "result", "result": state})


@app.get("/api/health")
def health() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "provider": "openrouter",
        "configured": bool(os.getenv("OPENROUTER_API_KEY")),
    }


@app.get("/api/analyses")
def list_analyses() -> list[dict[str, str]]:
    analyses = [
        analysis
        for topic in list_saved_topics()
        if (analysis := load_run(topic)) is not None
    ]
    recent = sorted(
        analyses,
        key=lambda analysis: analysis.get("timestamp", ""),
        reverse=True,
    )[:10]
    return [
        {
            "topic": analysis.get("topic", ""),
            "timestamp": analysis.get("timestamp", ""),
        }
        for analysis in recent
    ]


@app.get("/api/analysis")
def get_analysis(topic: str) -> dict:
    analysis = load_run(topic)
    if analysis is None:
        raise HTTPException(status_code=404, detail="Analysis not found.")
    return analysis


@app.post("/api/analyze")
def analyze(request: AnalysisRequest) -> dict:
    topic = validate_analysis_request(request)
    result = build_infera_graph().invoke(initial_state(topic))
    return persist_analysis(topic, result)


@app.post("/api/analyze/stream")
def stream_analysis(request: AnalysisRequest) -> StreamingResponse:
    topic = validate_analysis_request(request)
    return StreamingResponse(
        analysis_event_stream(topic),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
