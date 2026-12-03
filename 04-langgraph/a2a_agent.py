# =====================================================================
# SOU9NA — mini-SDK A2A pour les agents locaux
# Contrat identique à celui du RÉGISSEUR : JSON-RPC 2.0 `message/send`,
# en-tête `X-Internal-Token` (A2A_TOKEN), carte sur
# `/.well-known/agent-card.json`. Les handlers sync tournent dans un
# threadpool : le scrape / les PDF / le scoring ne bloquent pas l'event-loop.
# =====================================================================
from __future__ import annotations

import inspect
import os
import re
import time
import uuid
from typing import Any, Awaitable, Callable

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from a2a_env import charger_env

Handler = Callable[[dict[str, Any]], Any]


class RequeteA2A(BaseModel):
    jsonrpc: str = "2.0"
    id: str | None = None
    method: str
    params: dict[str, Any]


def _slug(nom: str) -> str:
    return re.sub(r"[^A-Z0-9]+", "_", nom.upper().replace("É", "E").replace("È", "E"))


def _extraire_data(params: dict[str, Any]) -> dict[str, Any]:
    try:
        message = params.get("message", {})
        for part in message.get("parts", []):
            if part.get("kind") == "data":
                return part.get("data", {})
    except Exception:
        pass
    raise HTTPException(status_code=400, detail="message.parts[].data attendu")


def _succes(identifiant: str | None, donnees: dict[str, Any]) -> dict[str, Any]:
    return {
        "jsonrpc": "2.0",
        "id": identifiant,
        "result": {"artifacts": [{"parts": [{"kind": "data", "data": donnees}]}]},
    }


def tracer_appel(*, request_id: str, agent: str, competence: str,
                 debut: float, statut: str, detail: str = "") -> None:
    """Trace un appel A2A dans lg_requests / lg_logs.

    Best-effort : l'observabilité ne doit jamais casser un agent.
    Si une requête porte déjà ce request_id, on ajoute une étape à cette
    requête (vue « de bout en bout ») ; sinon on crée la ligne.
    """
    dsn = os.getenv("DATABASE_URL", "").strip()
    if not dsn:
        return
    duree = time.monotonic() - debut
    try:
        import psycopg

        with psycopg.connect(dsn, autocommit=True, connect_timeout=3) as cnx:
            ligne = cnx.execute(
                "SELECT id FROM lg_requests WHERE message_id = %s "
                "ORDER BY started_at DESC LIMIT 1",
                (request_id,),
            ).fetchone()
            if ligne is None:
                ligne = cnx.execute(
                    "INSERT INTO lg_requests "
                    "(message_id, sender_phone, route, outcome, started_at, "
                    " finished_at, latency_ms) "
                    "VALUES (%s, %s, %s, %s, now(), now(), %s) RETURNING id",
                    (request_id, agent, f"a2a:{competence}", statut,
                     int(duree * 1000)),
                ).fetchone()
            cnx.execute(
                "INSERT INTO lg_logs (request_id, agent, duration_s, detail) "
                "VALUES (%s, %s, %s, %s)",
                (ligne[0], agent, round(duree, 3), detail[:500]),
            )
    except Exception:
        pass  # observabilité silencieuse en cas de base indisponible


def creer_app(nom: str, competences: dict[str, Handler],
              description: str = "") -> FastAPI:
    """Fabrique le serveur A2A d'un agent local."""
    charger_env()
    token = os.getenv("A2A_TOKEN", "")
    slug = _slug(nom)

    app = FastAPI(title=f"SOU9NA — {nom}", version="1.0.0")

    @app.get("/health")
    def sante() -> dict[str, Any]:
        return {"statut": "ok", "agent": nom, "competences": sorted(competences)}

    @app.get("/.well-known/agent-card.json")
    def carte() -> dict[str, Any]:
        port = os.getenv(f"{slug}_PORT", "8100")
        url = os.getenv(f"{slug}_URL", f"http://127.0.0.1:{port}")
        return {
            "name": nom,
            "description": description,
            "url": url,
            "version": "1.0.0",
            "securitySchemes": {
                "internal-token": {"type": "apiKey", "in": "header",
                                   "name": "X-Internal-Token"}},
            "security": [{"internal-token": []}],
            "defaultInputModes": ["application/json"],
            "defaultOutputModes": ["application/json"],
            "skills": [{"id": identifiant, "name": identifiant}
                       for identifiant in competences],
        }

    @app.post("/")
    async def message_send(requete: RequeteA2A,
                           x_internal_token: str | None = Header(default=None)):
        if token and x_internal_token != token:
            raise HTTPException(status_code=403, detail="token interne invalide")
        if requete.method != "message/send":
            return {"jsonrpc": "2.0", "id": requete.id,
                    "error": {"code": -32601,
                              "message": f"méthode inconnue : {requete.method}"}}

        donnees = _extraire_data(requete.params)
        debut = time.monotonic()
        message = requete.params.get("message", {})
        skill = (message.get("metadata", {}).get("skill_id")
                 or donnees.get("competence") or donnees.get("skill"))
        handler = competences.get(skill)

        # Contexte de traçabilité A2A (enveloppe commune cahier §5.1)
        donnees.setdefault("request_id", str(uuid.uuid4()))
        request_id = str(donnees.get("request_id") or uuid.uuid4())

        if handler is None:
            tracer_appel(request_id=request_id, agent=nom, competence=str(skill),
                         debut=debut, statut="error",
                         detail=f"error: compétence inconnue {skill!r}")
            return {"jsonrpc": "2.0", "id": requete.id,
                    "error": {"code": -32601,
                              "message": f"compétence inconnue : {skill!r} — "
                                         f"disponibles : {sorted(competences)}"}}

        try:
            if inspect.iscoroutinefunction(handler):
                resultat = await handler(donnees)
            else:
                resultat = await run_in_threadpool(handler, donnees)
        except Exception as exc:  # mode réel : erreur brute, jamais de bluff
            tracer_appel(request_id=request_id, agent=nom, competence=str(skill),
                         debut=debut, statut="error",
                         detail=f"error: {type(exc).__name__}: {exc}")
            return {"jsonrpc": "2.0", "id": requete.id,
                    "error": {"code": -32000,
                              "message": f"{type(exc).__name__}: {exc}"}}
        tracer_appel(request_id=request_id, agent=nom, competence=str(skill),
                     debut=debut, statut="ok", detail=f"{skill}: ok")
        return _succes(requete.id, resultat)

    return app
